import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Connection, IspSupportAnalysisStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { IMessageBroker, MESSAGE_BROKER, QUEUES } from '../../../shared/broker/message-broker.interface';
import { processorsEnabled } from '../../automation/worker/processors.gate';
import { SupportAnalysisRepository } from './support-analysis.repository';
import { SupportAnalysisReader } from './support-analysis.reader';
import { reusableSupportCheckpoint, reusableSupportEvidence } from './support-analysis.compat';
import type { IxcSubject } from './support-analysis.reader';
import { buildCustomerHistory, CustomerHistorySource } from './support-analysis.history';
import { buildEvidence, buildFieldAvailability, monthBounds, monthHasStarted } from './support-analysis.helpers';
import { LlmProviderService } from '../../ai/providers/llm-provider.service';
import { SafeIxcOrder, SupportAnalysisAiCheckpoint, SupportAnalysisCollectionCheckpoint, SupportAnalysisEvidence, SupportAnalysisFinancialCustomer, SupportAnalysisFinancialEvidence, SupportAnalysisFinancialQuery, SupportAnalysisGenerateOptions, SupportAnalysisJobData, SupportAnalysisRelatedOrder } from './support-analysis.types';
import { SupportAnalysisAiService } from './support-analysis.ai';
import { sanitizeIxcText } from './support-analysis.sanitizer';
import { IspConnectionResolver } from '../isp-connection.resolver';
import { FinancialReaderPageProgress, SupportAnalysisFinancialReader } from './support-analysis.financial-reader';
import { buildFinancialEvidence, emptyFinancialQuery, findFinancialCustomerGroups, financialCustomerFromScan, financialSubjectReasons } from './support-analysis.financial';
import { DEFAULT_LOOKBACK_DAYS, SUPPORT_ANALYSIS_STALE_AFTER_MS } from './support-analysis.constants';

const FINANCIAL_CUSTOMER_BATCH_SIZE = 8;

@Injectable()
export class SupportAnalysisService {
  private readonly logger = new Logger(SupportAnalysisService.name);

  constructor(
    private readonly repository: SupportAnalysisRepository,
    private readonly reader: SupportAnalysisReader,
    private readonly llm: LlmProviderService,
    private readonly aiAnalysis: SupportAnalysisAiService,
    private readonly connectionResolver: IspConnectionResolver,
    private readonly financialReader: SupportAnalysisFinancialReader,
    @Inject(MESSAGE_BROKER) private readonly broker: IMessageBroker,
  ) {}

  list() { return this.repository.list(); }

  async delete(id: string) {
    const result = await this.repository.deleteById(id);
    if (result.count) return { id, deleted: true };
    throw new NotFoundException('Relatório mensal não encontrado.');
  }

  async listSubjects() {
    const sources = await this.reader.listSubjects();
    return sources.flatMap(({ connection, subjects }) => subjects.map((subject) => ({
      connection_id: connection.id,
      connection_name: connection.name,
      id: subject.id,
      name: subject.name,
    })));
  }

  async findOne(id: string, canReadFinancial = false) {
    const item = await this.repository.findById(id);
    if (!item) throw new NotFoundException('Relatório mensal não encontrado.');
    const { analysis_checkpoint: _checkpoint, ...publicItem } = item;
    if (!item.include_financial_data || canReadFinancial || !isPlainRecord(item.evidence)) return publicItem;
    const evidence = item.evidence;
    const filters = isPlainRecord(evidence['filters']) ? { ...evidence['filters'] } : {};
    const availability = isPlainRecord(evidence['availability']) ? { ...evidence['availability'] } : {};
    availability['financial_data'] = {
      available: false, source: null, complete: false,
      reason: 'Dados financeiros ocultados: o usuário não tem a permissão ISP de consulta financeira.',
    };
    return {
      ...publicItem,
      evidence: {
        ...evidence,
        filters,
        availability,
        quadro_financeiro_cliente: {
          schema_version: 'newnet-ixc-support-financial/1.2',
          title_selection: null,
          status: 'not_authorized',
          collected_at: null,
          trigger_rule: null,
          trigger_order_count: 0,
          customer_count: 0,
          queried_contract_rows: 0,
          queried_title_rows: 0,
          unique_title_count: 0,
          deduplicated_title_rows: 0,
          payment_history: { available: false, source: null, reason: 'Dados financeiros ocultados por permissão.' },
          customers: [],
          balance_by_due_date: null,
          limitations: ['Dados financeiros ocultados: o usuário não tem a permissão ISP de consulta financeira.'],
        },
      } as Prisma.JsonObject,
    };
  }

  async continueAnalysis(
    id: string,
    canReadFinancial = false,
    aiOptions: Pick<SupportAnalysisGenerateOptions, 'connection_id' | 'model' | 'reasoning_effort'> = {},
  ) {
    const report = await this.repository.findById(id);
    if (!report) throw new NotFoundException('Relatório mensal não encontrado.');
    if (report.include_financial_data && !canReadFinancial) throw new ForbiddenException('A continuação deste relatório exige a permissão financeira ISP.');
    if (report.status === IspSupportAnalysisStatus.QUEUED || report.status === IspSupportAnalysisStatus.RUNNING) {
      const staleBefore = new Date(Date.now() - SUPPORT_ANALYSIS_STALE_AFTER_MS);
      if (report.updated_at >= staleBefore) {
        throw new BadRequestException('A análise ainda está ativa. Só é possível retomá-la após 10 minutos sem atualização.');
      }
      const staleClaim = await this.repository.transitionStaleActive(id, staleBefore, {
        status: IspSupportAnalysisStatus.FAILED,
        stage: 'FAILED',
        error_message: 'A execução ficou sem atualização por mais de 10 minutos. Os dados salvos foram preservados para retomada.',
        progress_detail: 'Execução parada sem atualização. A coleta salva pode ser retomada.',
        completed_at: new Date(),
      });
      if (!staleClaim.count) {
        throw new BadRequestException('A análise voltou a atualizar ou já foi retomada. Atualize a tela e tente novamente se ainda estiver parada.');
      }
    } else if (report.status !== IspSupportAnalysisStatus.FAILED) {
      throw new BadRequestException('Somente uma análise falha ou sem atualização pode ser continuada.');
    }
    const settings = report.ai_connection_id && report.requested_model
      ? { connection_id: report.ai_connection_id, model: report.requested_model, reasoning_effort: asReasoningEffort(report.reasoning_effort) }
      : await this.resolveAnalysisSettings(aiOptions);
    if (!report.ai_connection_id || !report.requested_model) await this.repository.update(id, {
      ai_connection_id: settings.connection_id,
      requested_model: settings.model,
      reasoning_effort: settings.reasoning_effort,
      model: settings.model,
    });
    const savedEvidence = reusableSupportEvidence(report.evidence);
    const canReuseEvidence = savedEvidence !== null;
    const canResumeCheckpoint = reusableSupportCheckpoint(report.analysis_checkpoint) !== null;
    const claim = await this.repository.transition(id, IspSupportAnalysisStatus.FAILED, {
      status: IspSupportAnalysisStatus.QUEUED, stage: 'QUEUED', error_message: null,
      completed_at: null,
      // Recheck the finance permission when resuming; a report's old authorization
      // must not grant a later caller permission to trigger new IXC finance reads.
      include_financial_data: canReadFinancial,
      progress_detail: canReuseEvidence ? 'Continuando com a coleta IXC já salva.'
        : canResumeCheckpoint ? 'Continuando do último assunto coletado.' : 'Reiniciando a coleta IXC incompleta.',
      ...(!canReuseEvidence && !canResumeCheckpoint ? { progress_current: 0, progress_total: 0 } : {}),
    });
    if (!claim.count) throw new BadRequestException('Somente uma análise falha ou sem atualização pode ser continuada.');
    try {
      const jobId = await this.broker.enqueue(QUEUES.ISP_SUPPORT_ANALYSIS, 'continue-month',
        { analysis_id: id } satisfies SupportAnalysisJobData, { jobId: randomUUID(), attempts: 1 });
      if (jobId.startsWith('inline:') && !processorsEnabled()) {
        throw new Error('A fila está indisponível nesta instalação.');
      }
    } catch {
      await this.repository.transition(id, IspSupportAnalysisStatus.QUEUED, {
        status: IspSupportAnalysisStatus.FAILED, stage: 'FAILED',
        error_message: 'Não foi possível enfileirar a continuação. Confira a fila e tente novamente.',
        completed_at: new Date(),
      });
      throw new BadRequestException('Não foi possível enfileirar a continuação.');
    }
    const summary = await this.repository.findSummaryById(id);
    if (!summary) throw new NotFoundException('Relatório mensal não encontrado.');
    return summary;
  }

  async generate(
    year: number,
    month: number,
    lookbackDays = DEFAULT_LOOKBACK_DAYS,
    userId?: string,
    options: SupportAnalysisGenerateOptions = {},
    canReadFinancial = false,
  ) {
    if (!Number.isInteger(year) || year < 2000 || year > new Date().getFullYear()) {
      throw new BadRequestException('Informe um ano entre 2000 e o ano atual.');
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new BadRequestException('Informe um mês entre 1 e 12.');
    if (!monthHasStarted(year, month)) {
      throw new BadRequestException('O mês selecionado ainda não começou.');
    }
    if (lookbackDays !== DEFAULT_LOOKBACK_DAYS) {
      throw new BadRequestException('O histórico técnico usa uma janela fixa de 30 dias.');
    }
    if (Boolean(options.ixc_connection_id) !== Boolean(options.ixc_subject_id)) {
      throw new BadRequestException('Para analisar um assunto, selecione o assunto e a conexão IXC correspondente.');
    }
    const aiSettings = await this.resolveAnalysisSettings(options);
    const existing = await this.repository.findActiveForPeriod(year, month, options.ixc_connection_id ?? null, options.ixc_subject_id ?? null, DEFAULT_LOOKBACK_DAYS);
    if (existing) return existing;

    const report = await this.repository.create({
      id: randomUUID(), year, month, lookback_days: DEFAULT_LOOKBACK_DAYS,
      include_financial_data: canReadFinancial,
      status: IspSupportAnalysisStatus.QUEUED, stage: 'QUEUED', created_by: userId ?? null,
      ai_connection_id: aiSettings.connection_id,
      requested_model: aiSettings.model,
      reasoning_effort: aiSettings.reasoning_effort,
      model: aiSettings.model,
      ixc_connection_id: options.ixc_connection_id ?? null,
      ixc_subject_id: options.ixc_subject_id ?? null,
      progress_detail: 'Na fila para coletar os registros do IXC.',
    });
    try {
      const jobId = await this.broker.enqueue(QUEUES.ISP_SUPPORT_ANALYSIS, 'generate-month', { analysis_id: report.id } satisfies SupportAnalysisJobData, { jobId: report.id, attempts: 1 });
      if (jobId.startsWith('inline:') && !processorsEnabled()) {
        await this.repository.update(report.id, {
          status: IspSupportAnalysisStatus.FAILED, stage: 'FAILED',
          error_message: 'O relatório não entrou na fila: Redis/worker indisponível nesta instalação.', completed_at: new Date(),
        });
      }
    } catch (error) {
      await this.repository.update(report.id, {
        status: IspSupportAnalysisStatus.FAILED, stage: 'FAILED',
        error_message: safeError(error), completed_at: new Date(),
      });
      throw new BadRequestException('Não foi possível iniciar a geração do relatório.');
    }
    return report;
  }

  async process(analysisId: string): Promise<void> {
    const report = await this.repository.findById(analysisId);
    if (!report) return;
    const storedEvidence = reusableSupportEvidence(report.evidence);
    const collectionIsReady = storedEvidence !== null;
    const claim = await this.repository.transition(analysisId, IspSupportAnalysisStatus.QUEUED, {
      status: IspSupportAnalysisStatus.RUNNING, started_at: new Date(),
      stage: collectionIsReady ? 'AI_ANALYSIS' : 'DISCOVER_SUBJECTS',
      error_message: null, completed_at: null,
    });
    if (!claim.count) return;
    try {
      if ((report.lookback_days ?? DEFAULT_LOOKBACK_DAYS) !== DEFAULT_LOOKBACK_DAYS) {
        throw new BadRequestException('Esta execução usa a regra histórica antiga. Exclua-a e inicie uma nova coleta com a regra atual.');
      }
      let evidence = storedEvidence;
      const savedCheckpoint = reusableSupportCheckpoint(report.analysis_checkpoint);
      if (!evidence) {
        await this.repository.update(analysisId, {
          stage: 'DISCOVER_SUBJECTS', progress_current: 0,
          progress_detail: 'Listando os assuntos do IXC antes de coletar as O.S.',
        });
        const lookbackDays = DEFAULT_LOOKBACK_DAYS;
        const bounds = monthBounds(report.year, report.month, lookbackDays);
        const extractionCutoffAt = new Date().toISOString();
        const sources = await this.reader.listSubjects(analysisId, {
          ixc_connection_id: report.ixc_connection_id,
          ixc_subject_id: report.ixc_subject_id,
        });
        const selectedSubject = report.ixc_subject_id
          ? sources.flatMap((source) => source.subjects).find((subject) => subject.id === report.ixc_subject_id)
          : undefined;
        await this.repository.update(analysisId, { ixc_subject_name: selectedSubject?.name ?? null });

        const scope = sources.flatMap(({ connection, subjects }) => subjects.map((subject) => ({
          connection_id: connection.id, connection_name: connection.name,
          subject_id: subject.id, subject_name: subject.name, source_type: subject.source_type,
        }))).sort((a, b) => `${a.connection_id}:${a.subject_id}`.localeCompare(`${b.connection_id}:${b.subject_id}`));
        const subjectKeys = scope.map((item) => checkpointSubjectKey(item.connection_id, item.subject_id));
        const scopeSignature = JSON.stringify(scope);
        const checkpoint = savedCheckpoint?.scope_signature === scopeSignature
          && JSON.stringify(savedCheckpoint.subject_keys) === JSON.stringify(subjectKeys) ? savedCheckpoint : null;
        if (!checkpoint && savedCheckpoint) {
          await this.repository.update(analysisId, { analysis_checkpoint: Prisma.DbNull, progress_current: 0 });
        }
        const rawOrders: Array<{ connection_id: string; connection_name: string; subject_name: string; order: SafeIxcOrder }> = checkpoint?.raw_orders ?? [];
        const seen = new Map<string, number>();
        rawOrders.forEach((item, index) => seen.set(`${item.connection_id}\u0000${item.order.id}`, index));
        let queriedRows = checkpoint?.queried_rows ?? 0;
        let deduplicatedRows = checkpoint?.deduplicated_rows ?? 0;
        let discardedNonfinalStatusRows = checkpoint?.discarded_nonfinal_status_rows ?? 0;
        const totalSubjects = sources.reduce((sum, source) => sum + source.subjects.length, 0);
        const processedSubjectKeys = new Set(checkpoint?.processed_subject_keys ?? []);
        let subjectCount = processedSubjectKeys.size;
        for (const { connection, subjects } of sources) {
          for (const subject of subjects) {
            const subjectKey = checkpointSubjectKey(connection.id, subject.id);
            if (processedSubjectKeys.has(subjectKey)) continue;
            const scan = await this.reader.listRelevantOrders(analysisId, connection, subject, bounds.start, bounds.query_end_exclusive);
            queriedRows += scan.queried_rows;
            deduplicatedRows += scan.deduplicated_rows;
            discardedNonfinalStatusRows += scan.discarded_nonfinal_status_rows;
            for (const order of scan.orders) {
              const key = `${connection.id}\u0000${order.id}`;
              const index = seen.get(key);
              if (index !== undefined) {
                const previous = rawOrders[index];
                previous.order = { ...previous.order, collected_by: [...new Set([...previous.order.collected_by, ...order.collected_by])] };
                deduplicatedRows += 1;
                continue;
              }
              seen.set(key, rawOrders.length);
              rawOrders.push({ connection_id: connection.id, connection_name: connection.name, subject_name: subject.name, order });
            }
            processedSubjectKeys.add(subjectKey);
            subjectCount = processedSubjectKeys.size;
            const checkpointToSave: SupportAnalysisCollectionCheckpoint = {
              schema_version: 'newnet-ixc-support-checkpoint/2',
              scope_signature: scopeSignature,
              subject_keys: subjectKeys,
              processed_subject_keys: [...processedSubjectKeys],
              raw_orders: rawOrders,
              queried_rows: queriedRows,
              deduplicated_rows: deduplicatedRows,
              discarded_nonfinal_status_rows: discardedNonfinalStatusRows,
            };
            await this.repository.update(analysisId, {
              stage: 'SUBJECT_SCAN', progress_current: subjectCount, progress_total: totalSubjects,
              source_order_count: rawOrders.length,
              analysis_checkpoint: checkpointToSave as object,
              progress_detail: `Coleta de O.S. ${subjectCount}/${totalSubjects}: ${connection.name} · ${subject.name} · ${rawOrders.length} registros únicos.`,
            });
          }
        }

        const built = buildEvidence(report.year, report.month, lookbackDays, sources, rawOrders, {
          queried_rows: queriedRows, deduplicated_rows: deduplicatedRows,
          discarded_nonfinal_status_rows: discardedNonfinalStatusRows,
        });
        const structureOrders = new Map<string, { connection_id: string; connection_name: string; source_fields: Record<string, unknown>; field_availability: Record<string, 'present' | 'empty' | 'not_returned'> }>();
        for (const item of built.workOrders) {
          if (item.id_cliente === '2') structureOrders.set(`${item.connection_id}\u0000${item.id}`, {
            connection_id: item.connection_id, connection_name: item.connection_name,
            source_fields: item.source_fields,
            field_availability: item.field_availability,
          });
        }
        let structureQueryRows = 0;
        let structureDeduplicatedRows = 0;
        let structureSourceErrors = 0;
        let structureLimitation: string | null = null;
        {
          for (const { connection } of sources) {
            try {
              const scan = await this.reader.listStructureOrders(analysisId, connection, bounds.start, bounds.query_end_exclusive);
              structureQueryRows += scan.queried_rows;
              structureDeduplicatedRows += scan.deduplicated_rows;
              for (const order of scan.orders) structureOrders.set(`${connection.id}\u0000${order.id}`, {
                connection_id: connection.id, connection_name: connection.name,
                source_fields: order.source_fields ?? {},
                field_availability: buildFieldAvailability(order.source_fields ?? {}),
              });
            } catch (error) {
              await this.assertRunning(analysisId);
              structureSourceErrors += 1;
              structureLimitation = `A consulta complementar do cadastro de estrutura ID 2 falhou em ${connection.name}.`;
              this.logger.warn(`${structureLimitation} ${(error as Error).message}`);
            }
          }
        }
        const customerHistorySources: CustomerHistorySource[] = [];
        const subjectCatalogs = new Map<string, IxcSubject[]>();
        let historySourceErrors = 0;
        let subjectCatalogErrors = 0;
        const subjectCatalogStatuses = new Map<string, { collection_status: 'complete' | 'partial'; limitation: string | null }>();
        let historyConnectionCount = 0;
        for (const { connection, subjects } of sources) {
          try {
            subjectCatalogs.set(connection.id, await this.reader.listSubjectCatalog(connection, analysisId));
            subjectCatalogStatuses.set(connection.id, { collection_status: 'complete', limitation: null });
          } catch (error) {
            await this.assertRunning(analysisId);
            subjectCatalogErrors += 1;
            subjectCatalogs.set(connection.id, subjects);
            subjectCatalogStatuses.set(connection.id, {
              collection_status: 'partial', limitation: 'O catálogo completo de assuntos não pôde ser consultado nesta conexão.',
            });
            this.logger.warn(`Catálogo de assuntos incompleto em ${connection.name}: ${(error as Error).message}`);
          }
          const mainOrders = built.workOrders.filter((order) => order.connection_id === connection.id);
          const primaryIds = new Set(mainOrders.map((order) => order.id));
          const primary = rawOrders.filter((item) => item.connection_id === connection.id && primaryIds.has(item.order.id)).map((item) => item.order);
          try {
            const scan = await this.reader.listCustomerHistoryOrders(analysisId, connection, primary, extractionCutoffAt, lookbackDays);
            customerHistorySources.push({ connection_id: connection.id, orders: scan.orders, queried_rows: scan.queried_rows, deduplicated_rows: scan.deduplicated_rows });
            built.evidence.filters['customer_history_queried_rows'] = Number(built.evidence.filters['customer_history_queried_rows'] ?? 0) + scan.queried_rows;
            built.evidence.filters['customer_history_deduplicated_rows'] = Number(built.evidence.filters['customer_history_deduplicated_rows'] ?? 0) + scan.deduplicated_rows;
          } catch (error) {
            await this.assertRunning(analysisId);
            historySourceErrors += 1;
            customerHistorySources.push({ connection_id: connection.id, orders: [], queried_rows: 0, deduplicated_rows: 0, failed: true });
            this.logger.warn(`Histórico complementar indisponível em ${connection.name}: ${(error as Error).message}`);
          }
          historyConnectionCount += 1;
          await this.repository.update(analysisId, {
            stage: 'CUSTOMER_HISTORY_SCAN', progress_current: historyConnectionCount,
            progress_total: sources.length,
            progress_detail: `Histórico de clientes: ${historyConnectionCount}/${sources.length} conexões consultadas.`,
          });
        }

        const primaryOrders = built.workOrders;
        const customerHistory = buildCustomerHistory(primaryOrders, customerHistorySources, subjectCatalogs, historySourceErrors, extractionCutoffAt, lookbackDays);
        built.evidence.customer_history = customerHistory;
        built.evidence.all_subject_catalogs = [...subjectCatalogs.entries()].map(([connection_id, subjects]) => {
          const catalogStatus = subjectCatalogStatuses.get(connection_id) ?? {
            collection_status: 'partial' as const, limitation: 'Não foi possível confirmar a cobertura do catálogo de assuntos.',
          };
          return {
            connection_id,
            ...catalogStatus,
            subjects: subjects.map(({ id, name, source_type, source_fields }) => ({ id, name, source_type, source_fields })),
          };
        });
        built.evidence.structure_orders = [...structureOrders.values()];
        built.evidence.structure_collection = {
          available: structureSourceErrors === 0,
          queried_rows: structureQueryRows,
          deduplicated_rows: structureDeduplicatedRows,
          source_errors: structureSourceErrors,
          limitation: structureLimitation,
        };
        const relatedEventOrders: SupportAnalysisRelatedOrder[] = [];
        let relatedOrderQueryRows = 0;
        let relatedOrderDeduplicatedRows = 0;
        let relatedOrderSourceErrors = 0;
        let relatedOrderQueryTriggered = false;
        let relatedOrderLimitation: string | null = null;
        const relatedQueries = sources.map(({ connection }) => {
          const catalog = subjectCatalogs.get(connection.id) ?? [];
          const eligibleSubjects = catalog.filter((subject) => financialSubjectReasons(subject.name).length > 0);
          const eligibleIds = new Set(eligibleSubjects.map((subject) => subject.id));
          const eligiblePrimary = rawOrders
            .filter((item) => item.connection_id === connection.id && eligibleIds.has(item.order.id_assunto ?? ''))
            .map((item) => item.order);
          return { connection, eligibleSubjects, eligiblePrimary };
        }).filter((query) => query.eligiblePrimary.length > 0);
        for (let relatedIndex = 0; relatedIndex < relatedQueries.length; relatedIndex += 1) {
          const { connection, eligibleSubjects, eligiblePrimary } = relatedQueries[relatedIndex];
          if (!subjectCatalogStatuses.get(connection.id)?.collection_status || subjectCatalogStatuses.get(connection.id)?.collection_status !== 'complete') {
            relatedOrderSourceErrors += 1;
            relatedOrderLimitation = 'O catálogo completo do IXC não ficou disponível; a busca por O.S. relacionadas de cancelamento/retirada pode estar incompleta.';
          }
          if (!eligibleSubjects.length) continue;
          try {
            relatedOrderQueryTriggered = true;
            const scan = await this.reader.listRelatedCancellationOrders(
              analysisId, connection, eligiblePrimary, eligibleSubjects.map((subject) => subject.id),
              { source_index: relatedIndex, source_count: relatedQueries.length },
            );
            relatedOrderQueryRows += scan.queried_rows;
            relatedOrderDeduplicatedRows += scan.deduplicated_rows;
            for (const order of scan.orders) {
              const customerPrimary = eligiblePrimary.filter((primary) => primary.id_cliente === order.id_cliente);
              const subject = eligibleSubjects.find((candidate) => candidate.id === order.id_assunto);
              const sourceFields = order.source_fields ?? {};
              relatedEventOrders.push({
                connection_id: connection.id,
                connection_name: connection.name,
                id: order.id,
                evidence_ref: `${connection.id}:${order.id}`,
                id_cliente: order.id_cliente,
                id_contrato_kit: order.id_contrato_kit,
                id_login: order.id_login,
                id_assunto: order.id_assunto,
                assunto: subject?.name ?? null,
                status: order.status,
                data_abertura: order.data_abertura,
                data_fechamento: order.data_fechamento,
                mensagem: order.mensagem,
                resposta: order.mensagem_resposta,
                solucao: order.solucao,
                source_fields: sourceFields,
                field_availability: buildFieldAvailability(sourceFields),
                primary_order_refs: customerPrimary.map((primary) => `${connection.id}:${primary.id}`),
                link_assessment: assessRelatedOrderLink(customerPrimary, order),
              });
            }
          } catch (error) {
            await this.assertRunning(analysisId);
            relatedOrderSourceErrors += 1;
            relatedOrderLimitation = `A busca de O.S. relacionadas de cancelamento/retirada falhou em ${connection.name}.`;
            this.logger.warn(`${relatedOrderLimitation} ${(error as Error).message}`);
          }
        }
        const relatedOrderByKey = new Map(relatedEventOrders.map((order) => [`${order.connection_id}\u0000${order.id}`, order]));
        built.evidence.cancelamentos_e_retiradas_relacionados = {
          available: relatedOrderSourceErrors === 0,
          query_status: relatedOrderSourceErrors > 0 ? 'partial' : relatedOrderQueryTriggered ? 'complete' : 'not_triggered',
          queried_rows: relatedOrderQueryRows,
          unique_records: relatedOrderByKey.size,
          deduplicated_rows: relatedOrderDeduplicatedRows,
          source_errors: relatedOrderSourceErrors,
          records: [...relatedOrderByKey.values()],
          limitation: relatedOrderLimitation,
        };
        const historicalLinks = customerHistory.records.flatMap((record) => record.historical_orders.map((order) => ({ record, order })));
        const uniqueHistoryOrders = new Set(historicalLinks.map(({ order }) => `${order.connection_id}\u0000${order.id}`));
        const uniqueDuringExecution = new Set(historicalLinks.filter(({ order }) => order.relation_to_primary === 'opened_during_primary')
          .map(({ order }) => `${order.connection_id}\u0000${order.id}`));
        built.evidence.coverage.customer_history_order_count = uniqueHistoryOrders.size;
        built.evidence.coverage.customer_history_link_count = historicalLinks.length;
        built.evidence.coverage.customer_history_followup_order_count = 0;
        built.evidence.coverage.customer_history_during_execution_order_count = uniqueDuringExecution.size;
        built.evidence.coverage.customer_history_query_rows = customerHistory.queried_rows;
        built.evidence.coverage.customer_history_deduplicated_rows = customerHistory.deduplicated_rows;
        built.evidence.coverage.customer_history_source_errors = customerHistory.source_errors;
        built.evidence.coverage.subject_catalog_errors = subjectCatalogErrors;
        built.evidence.coverage.structure_order_count = structureOrders.size;
        built.evidence.coverage.structure_query_rows = structureQueryRows;
        built.evidence.coverage.structure_deduplicated_rows = structureDeduplicatedRows;
        built.evidence.coverage.structure_source_errors = structureSourceErrors;
        built.evidence.coverage.related_cancellation_order_count = relatedOrderByKey.size;
        built.evidence.coverage.related_cancellation_query_rows = relatedOrderQueryRows;
        built.evidence.coverage.related_cancellation_source_errors = relatedOrderSourceErrors;
        built.evidence.coverage.complete = built.evidence.coverage.complete && customerHistory.complete
          && historySourceErrors === 0 && subjectCatalogErrors === 0 && structureSourceErrors === 0 && relatedOrderSourceErrors === 0;
        built.evidence.coverage.errors = historySourceErrors + subjectCatalogErrors + structureSourceErrors + relatedOrderSourceErrors;
        built.evidence.filters['extraction_cutoff_at'] = extractionCutoffAt;
        built.evidence.availability.customer_history = {
          available: customerHistory.available,
          source: customerHistory.available ? 'su_oss_chamado' : null,
          complete: customerHistory.complete,
          reason: customerHistory.complete
            ? `O.S. de todos os assuntos consultadas por id_cliente: ${lookbackDays} dias antes de cada O.S. principal e durante sua execução, até o fechamento.`
            : 'Há vínculos sem cobertura completa; consulte collection_status e limitation em customer_history.records.',
        };
        evidence = built.evidence;
        await this.repository.update(analysisId, {
          stage: 'EVIDENCE_READY', progress_current: 1, progress_total: 1,
          source_connection_count: evidence.coverage.connection_count,
          source_subject_count: evidence.coverage.subject_count,
          source_order_count: evidence.coverage.order_count,
          source_client_count: evidence.coverage.client_count,
          evidence: evidence as object,
          analysis_checkpoint: Prisma.DbNull,
          progress_detail: `Coleta salva: ${evidence.coverage.monthly_order_count} O.S. fechadas no período, ${evidence.coverage.customer_history_order_count} O.S. históricas únicas em ${evidence.coverage.customer_history_link_count} vínculos.`,
        });
      }

      if (evidence) {
        evidence.schema_version = '5.0';
        evidence = await this.collectFinancialEvidence(analysisId, evidence, report.include_financial_data);
      }
      if (!evidence) throw new BadRequestException('A coleta não produziu evidências que possam ser analisadas.');

      await this.assertRunning(analysisId);
      const aiCheckpoint = reusableAnalysisAiCheckpoint(report.analysis_checkpoint);
      const aiResult = await this.aiAnalysis.generate(evidence, {
        connection_id: report.ai_connection_id ?? '',
        model: report.requested_model ?? report.model ?? '',
        reasoning_effort: asReasoningEffort(report.reasoning_effort),
      }, aiCheckpoint, async ({ checkpoint, current, total, detail }) => {
        await this.repository.update(analysisId, {
          stage: 'AI_ANALYSIS', progress_current: current, progress_total: total,
          progress_detail: detail, analysis_checkpoint: checkpoint as object,
          model: report.requested_model ?? report.model,
          prompt_tokens: checkpoint.prompt_tokens,
          completion_tokens: checkpoint.completion_tokens,
          cost_usd: checkpoint.cost_usd,
        });
      });

      await this.repository.update(analysisId, {
        status: IspSupportAnalysisStatus.COMPLETED, stage: 'COMPLETED',
        progress_current: 100, progress_total: 100,
        progress_detail: 'Análise concluída. O JSON de evidências IXC permanece disponível para download.',
        report: aiResult.report as object, analysis_checkpoint: Prisma.DbNull,
        model: aiResult.report.model,
        prompt_tokens: aiResult.checkpoint.prompt_tokens,
        completion_tokens: aiResult.checkpoint.completion_tokens,
        cost_usd: aiResult.checkpoint.cost_usd,
        completed_at: new Date(), error_message: null,
      });
    } catch (error) {
      const currentStatus = await this.repository.findStatus(analysisId).catch(() => null);
      if (currentStatus !== IspSupportAnalysisStatus.RUNNING) {
        if (currentStatus === null) this.logger.log(`Análise mensal ${analysisId} foi removida; execução interrompida no próximo checkpoint.`);
        return;
      }
      const message = safeError(error);
      this.logger.error(`Análise mensal ${analysisId} falhou: ${message}`);
      await this.repository.update(analysisId, {
        status: IspSupportAnalysisStatus.FAILED, stage: 'FAILED', error_message: message,
        completed_at: new Date(), progress_detail: 'A coleta ou análise foi interrompida. Veja o motivo registrado.',
      });
    }
  }

  private async collectFinancialEvidence(
    analysisId: string,
    evidence: SupportAnalysisEvidence,
    accessGranted: boolean,
  ): Promise<SupportAnalysisEvidence> {
    const collectionAt = typeof evidence.filters['extraction_cutoff_at'] === 'string'
      ? evidence.filters['extraction_cutoff_at'] : evidence.generated_at;
    const groups = findFinancialCustomerGroups(evidence);
    const progressScale = 1_000;
    if (groups.length === 0) {
      const financial = buildFinancialEvidence([], true, collectionAt);
      this.applyFinancialEvidence(evidence, financial);
      await this.repository.update(analysisId, {
        stage: 'FINANCIAL_SCAN', progress_current: progressScale, progress_total: progressScale,
        progress_detail: 'Nenhuma O.S. principal de cancelamento ou retirada de material foi encontrada; financeiro não consultado.',
        evidence: evidence as object,
      });
      return evidence;
    }

    if (!accessGranted) {
      const financial = buildFinancialEvidence([], false, collectionAt);
      this.applyFinancialEvidence(evidence, financial);
      await this.repository.update(analysisId, {
        stage: 'FINANCIAL_SCAN', progress_current: progressScale, progress_total: progressScale,
        progress_detail: 'Dados financeiros não consultados: permissão financeira ISP ausente.',
        evidence: evidence as object,
      });
      return evidence;
    }

    const progressTotal = groups.length * progressScale;
    await this.repository.update(analysisId, {
      stage: 'FINANCIAL_SCAN', progress_total: progressTotal,
      progress_detail: `Preparando consulta financeira para ${groups.length} cliente(s).`,
    });

    let activeConnections: Connection[] = [];
    let connectionResolutionFailed = false;
    try {
      activeConnections = await this.connectionResolver.resolveAll();
    } catch {
      connectionResolutionFailed = true;
    }
    const connectionById = new Map(activeConnections.map((connection) => [connection.id, connection]));
    const savedFinancial = evidence.quadro_financeiro_cliente;
    const canReuseOpenTitleCollection = evidence.schema_version === '5.0'
      && savedFinancial?.schema_version === 'newnet-ixc-support-financial/1.2'
      && savedFinancial.title_selection?.scope === 'open_only';
    const eligibleKeys = new Set(groups.map((group, index) => financialGroupKey(group, index)));
    const customers = new Map<string, SupportAnalysisFinancialCustomer>(canReuseOpenTitleCollection
      ? savedFinancial.customers
        .filter((customer) => eligibleKeys.has(financialCustomerKey(customer)))
        .map((customer) => [financialCustomerKey(customer), customer]) : []);
    const completedGroupIndexes = new Set<number>();
    groups.forEach((group, index) => {
      const previous = customers.get(financialGroupKey(group, index));
      if (previous?.status === 'complete' || previous?.status === 'no_customer_id') completedGroupIndexes.add(index);
    });
    await this.repository.update(analysisId, {
      stage: 'FINANCIAL_SCAN',
      progress_current: Math.min(progressTotal, completedGroupIndexes.size * progressScale),
      progress_total: progressTotal,
      progress_detail: completedGroupIndexes.size
        ? `Retomando consulta financeira: ${completedGroupIndexes.size}/${groups.length} clientes já concluídos.`
        : `Consultando dados financeiros em lotes de até ${FINANCIAL_CUSTOMER_BATCH_SIZE} clientes.`,
    });
    const customerFractions = new Map<number, number>();
    let progressWriteQueue: Promise<void> = Promise.resolve();
    let progressWarningLogged = false;

    const queueProgressWrite = (detail: string) => {
      const fraction = [...customerFractions.values()].reduce((sum, value) => sum + value, 0);
      const current = Math.min(progressTotal, Math.floor((completedGroupIndexes.size + fraction) * progressScale));
      progressWriteQueue = progressWriteQueue.then(async () => {
        try {
          await this.assertRunning(analysisId);
          await this.repository.update(analysisId, {
            stage: 'FINANCIAL_SCAN', progress_current: current, progress_total: progressTotal,
            progress_detail: detail,
          });
        } catch (error) {
          await this.assertRunning(analysisId);
          if (!progressWarningLogged) {
            progressWarningLogged = true;
            this.logger.warn(`O progresso da consulta financeira não pôde ser salvo: ${(error as Error).message}`);
          }
        }
      });
      return progressWriteQueue;
    };

    const persistCustomers = async (batch: Array<{ index: number; group: ReturnType<typeof findFinancialCustomerGroups>[number]; customer: SupportAnalysisFinancialCustomer }>, detail: string) => {
      if (batch.length === 0) return;
      await this.assertRunning(analysisId);
      await progressWriteQueue;
      for (const item of batch) {
        customers.set(financialGroupKey(item.group, item.index), item.customer);
        completedGroupIndexes.add(item.index);
        customerFractions.delete(item.index);
      }
      const financial = buildFinancialEvidence([...customers.values()], true, collectionAt);
      this.applyFinancialEvidence(evidence, financial);
      await this.repository.update(analysisId, {
        stage: 'FINANCIAL_SCAN',
        progress_current: Math.min(progressTotal, completedGroupIndexes.size * progressScale),
        progress_total: progressTotal,
        progress_detail: detail,
        evidence: evidence as object,
      });
    };

    const pendingByConnection = new Map<string, Array<{ index: number; group: ReturnType<typeof findFinancialCustomerGroups>[number] }>>();
    const unavailableCustomers: Array<{ index: number; group: ReturnType<typeof findFinancialCustomerGroups>[number]; customer: SupportAnalysisFinancialCustomer }> = [];
    groups.forEach((group, index) => {
      if (completedGroupIndexes.has(index)) return;
      const previous = customers.get(financialGroupKey(group, index));
      if (previous?.status === 'complete') return;
      if (!group.id_cliente || !/^[1-9]\d*$/.test(group.id_cliente)) {
        unavailableCustomers.push({
          index,
          group,
          customer: financialCustomerFromScan(group,
            emptyFinancialQuery('no_customer_id'), emptyFinancialQuery('no_customer_id')),
        });
        return;
      }
      const connection = connectionById.get(group.connection_id);
      if (!connection) {
        const limitation = connectionResolutionFailed
          ? 'Nenhuma conexão IXC ativa pôde ser resolvida para a consulta financeira.'
          : 'A conexão IXC usada na coleta principal não está ativa para a consulta financeira.';
        const unavailable = failedFinancialQuery(limitation);
        unavailableCustomers.push({ index, group, customer: financialCustomerFromScan(group, unavailable, unavailable) });
        return;
      }
      const connectionGroups = pendingByConnection.get(group.connection_id) ?? [];
      connectionGroups.push({ index, group });
      pendingByConnection.set(group.connection_id, connectionGroups);
    });

    if (unavailableCustomers.length) {
      await persistCustomers(unavailableCustomers, `Consulta financeira: ${completedGroupIndexes.size + unavailableCustomers.length}/${groups.length} clientes sem leitura IXC disponível.`);
    }

    const batches = [...pendingByConnection.entries()].flatMap(([connectionId, connectionGroups]) => {
      const connection = connectionById.get(connectionId)!;
      const chunks: Array<{ connection: Connection; items: typeof connectionGroups }> = [];
      for (let offset = 0; offset < connectionGroups.length; offset += FINANCIAL_CUSTOMER_BATCH_SIZE) {
        chunks.push({ connection, items: connectionGroups.slice(offset, offset + FINANCIAL_CUSTOMER_BATCH_SIZE) });
      }
      return chunks;
    });

    for (let batchIndex = 0; batchIndex < batches.length; batchIndex += 1) {
      const { connection, items } = batches[batchIndex];
      await this.assertRunning(analysisId);
      const ids = items.map(({ group }) => group.id_cliente!);
      const tableProgress: Record<string, number> = { cliente_contrato: 0, fn_areceber: 0 };
      const onPageProgress = async (pageProgress: FinancialReaderPageProgress) => {
        tableProgress[pageProgress.table] = Math.max(tableProgress[pageProgress.table] ?? 0, pageProgress.page_fraction);
        const fraction = (tableProgress['cliente_contrato'] + tableProgress['fn_areceber']) / 2;
        for (const item of items) customerFractions.set(item.index, fraction);
        await queueProgressWrite(
          `Consulta financeira: lote ${batchIndex + 1}/${batches.length} · clientes ${ids.join(', ')} · ${pageProgress.table} · página ${pageProgress.page} · ${pageProgress.unique_records} registro(s) único(s).`,
        );
      };

      let scans: Map<string, { contracts: SupportAnalysisFinancialQuery; titles: SupportAnalysisFinancialQuery }>;
      try {
        scans = await this.financialReader.collectCustomers(connection, ids, onPageProgress);
        await this.assertRunning(analysisId);
      } catch {
        await this.assertRunning(analysisId);
        const unavailable = failedFinancialQuery('A consulta financeira foi interrompida antes de concluir; confira o acesso à conexão IXC e continue a execução.');
        scans = new Map(ids.map((id) => [id, { contracts: unavailable, titles: unavailable }]));
      }

      const completedBatch = items.map(({ index, group }) => {
        const scan = scans.get(group.id_cliente!) ?? {
          contracts: failedFinancialQuery(`A consulta de contrato não retornou estado para o cliente ${group.id_cliente}.`),
          titles: failedFinancialQuery(`A consulta de títulos não retornou estado para o cliente ${group.id_cliente}.`),
        };
        return { index, group, customer: financialCustomerFromScan(group, scan.contracts, scan.titles) };
      });
      await persistCustomers(completedBatch,
        `Consulta financeira ${completedGroupIndexes.size + completedBatch.length}/${groups.length}: lote ${batchIndex + 1}/${batches.length} concluído.`);
    }
    await progressWriteQueue;
    return evidence;
  }

  private applyFinancialEvidence(evidence: SupportAnalysisEvidence, financial: SupportAnalysisFinancialEvidence) {
    evidence.quadro_financeiro_cliente = financial;
    evidence.availability.financial_data = {
      available: financial.status === 'complete' || financial.status === 'partial',
      source: financial.customers.length ? ['cliente_contrato', 'fn_areceber'] : null,
      complete: financial.status === 'complete' || financial.status === 'not_triggered',
      reason: financial.status === 'complete'
            ? 'Contratos e títulos consultados para todas as O.S. principais elegíveis de cancelamento ou retirada de material.'
        : financial.status === 'partial'
          ? 'A consulta financeira ficou parcial; veja estados e limitações por cliente em quadro_financeiro_cliente.'
          : financial.status === 'not_authorized'
            ? 'A permissão ISP de consulta financeira não estava concedida; nenhuma tabela financeira foi consultada.'
            : 'Nenhuma O.S. principal finalizada de cancelamento ou retirada de material acionou uma consulta financeira.',
    };
  }

  private async assertRunning(analysisId: string) {
    const status = await this.repository.findStatus(analysisId);
    if (status !== IspSupportAnalysisStatus.RUNNING) throw new Error('A análise foi cancelada pelo usuário.');
  }

  private async resolveAnalysisSettings(options: SupportAnalysisGenerateOptions) {
    if (!options.connection_id || !options.model) {
      throw new BadRequestException('Selecione a conexão de IA e o modelo para iniciar a análise.');
    }
    const resolved = await this.llm.resolveConnection(options.connection_id);
    const model = options.model.trim();
    if (!/^[a-zA-Z0-9._:/-]{1,120}$/.test(model)
      || (model === 'default' && resolved.connection.provider_key !== 'codex-cli')) {
      throw new BadRequestException('Selecione um modelo válido para a conexão de IA.');
    }
    const provider = resolved.connection.provider_key;
    const supportsEffort = provider === 'codex-cli' || (provider === 'openai' && /^(gpt-[56]|o\d)/i.test(model));
    const effort = supportsEffort ? options.reasoning_effort ?? 'low' : null;
    if (effort === 'xhigh' && provider === 'openai'
      && !(/^gpt-6(?:[.-]|$)/i.test(model) || /^gpt-5\.(?:[4-9]|[1-9]\d)(?:[.-]|$)/i.test(model))) {
      throw new BadRequestException('Esforço extra alto não está disponível para este modelo.');
    }
    return { connection_id: resolved.connection.id, model, reasoning_effort: effort };
  }

}

function asReasoningEffort(value: string | null): 'low' | 'medium' | 'high' | 'xhigh' | null {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'xhigh' ? value : null;
}

function reusableAnalysisAiCheckpoint(value: Prisma.JsonValue | null): SupportAnalysisAiCheckpoint | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const checkpoint = value as Record<string, unknown>;
  if (checkpoint['schema_version'] !== 'newnet-ixc-support-ai-checkpoint/2'
    || typeof checkpoint['batch_char_limit'] !== 'number'
    || typeof checkpoint['merge_group_size'] !== 'number'
    || !Array.isArray(checkpoint['batch_summaries'])
    || !checkpoint['batch_summaries'].every((item) => typeof item === 'string')) return null;
  return {
    schema_version: 'newnet-ixc-support-ai-checkpoint/2',
    batch_char_limit: checkpoint['batch_char_limit'],
    merge_group_size: checkpoint['merge_group_size'],
    phase: checkpoint['phase'] === 'merge' ? 'merge' : 'batches',
    batch_summaries: checkpoint['batch_summaries'] as string[],
    merge_input: Array.isArray(checkpoint['merge_input'])
      ? checkpoint['merge_input'].filter((item): item is string => typeof item === 'string') : [],
    merge_output: Array.isArray(checkpoint['merge_output'])
      ? checkpoint['merge_output'].filter((item): item is string => typeof item === 'string') : [],
    merge_index: typeof checkpoint['merge_index'] === 'number' ? checkpoint['merge_index'] : 0,
    completed_calls: typeof checkpoint['completed_calls'] === 'number' ? checkpoint['completed_calls'] : 0,
    prompt_tokens: typeof checkpoint['prompt_tokens'] === 'number' ? checkpoint['prompt_tokens'] : 0,
    completion_tokens: typeof checkpoint['completion_tokens'] === 'number' ? checkpoint['completion_tokens'] : 0,
    cost_usd: typeof checkpoint['cost_usd'] === 'number' ? checkpoint['cost_usd'] : 0,
  };
}

function safeError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'falha desconhecida';
  return sanitizeIxcText(message).slice(0, 500) || 'Falha ao consultar o IXC. Confira a conexão ERP e a fila do worker; depois continue a coleta.';
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function financialCustomerKey(customer: SupportAnalysisFinancialCustomer): string {
  const customerPart = customer.id_cliente
    ?? `sem_cliente:${customer.ordens_acionadoras[0]?.id_os ?? 'desconhecido'}`;
  return `${customer.connection_id}\u0000${customerPart}`;
}

function financialGroupKey(
  group: ReturnType<typeof findFinancialCustomerGroups>[number],
  index: number,
): string {
  const customerPart = group.id_cliente
    ?? `sem_cliente:${group.ordens_acionadoras[0]?.id_os ?? index}`;
  return `${group.connection_id}\u0000${customerPart}`;
}

function assessRelatedOrderLink(primaryOrders: SafeIxcOrder[], relatedOrder: SafeIxcOrder): SupportAnalysisRelatedOrder['link_assessment'] {
  if (primaryOrders.some((order) => order.id_contrato_kit && relatedOrder.id_contrato_kit
    && order.id_contrato_kit === relatedOrder.id_contrato_kit)) return 'same_contract';
  if (primaryOrders.some((order) => order.id_login && relatedOrder.id_login
    && order.id_login === relatedOrder.id_login)) return 'same_login';
  const hasDifferentContract = primaryOrders.some((order) => order.id_contrato_kit && relatedOrder.id_contrato_kit
    && order.id_contrato_kit !== relatedOrder.id_contrato_kit);
  const hasDifferentLogin = primaryOrders.some((order) => order.id_login && relatedOrder.id_login
    && order.id_login !== relatedOrder.id_login);
  return hasDifferentContract && hasDifferentLogin ? 'different_contract_and_login' : 'not_enough_fields';
}

function failedFinancialQuery(limitation: string): SupportAnalysisFinancialQuery {
  return {
    status: 'failed', queried_rows: 0, unique_records: 0, deduplicated_rows: 0,
    records: [], limitation,
  };
}

/** Checkpoint strings are stored as PostgreSQL JSONB, which cannot contain U+0000. */
function checkpointSubjectKey(connectionId: string, subjectId: string): string {
  return `${connectionId.length}:${connectionId}${subjectId}`;
}
