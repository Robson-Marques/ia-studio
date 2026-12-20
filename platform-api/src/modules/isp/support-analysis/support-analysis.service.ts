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
import { buildEvidence, buildFieldAvailability, hasPeriodActivity, monthBounds, monthHasStarted } from './support-analysis.helpers';
import { LlmProviderService } from '../../ai/providers/llm-provider.service';
import { SafeIxcOrder, SupportAnalysisAiCheckpoint, SupportAnalysisCollectionCheckpoint, SupportAnalysisEvidence, SupportAnalysisFinancialCustomer, SupportAnalysisFinancialEvidence, SupportAnalysisFinancialQuery, SupportAnalysisGenerateOptions, SupportAnalysisJobData } from './support-analysis.types';
import { SupportAnalysisAiService } from './support-analysis.ai';
import { sanitizeIxcText } from './support-analysis.sanitizer';
import { IspConnectionResolver } from '../isp-connection.resolver';
import { FinancialReaderPageProgress, SupportAnalysisFinancialReader } from './support-analysis.financial-reader';
import { buildFinancialEvidence, emptyFinancialQuery, findFinancialCustomerGroups, financialCustomerFromScan } from './support-analysis.financial';
import { DEFAULT_LOOKBACK_DAYS, SUPPORTED_LOOKBACK_DAYS } from './support-analysis.constants';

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
          schema_version: 'newnet-ixc-support-financial/1.1',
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
    if (!claim.count) throw new BadRequestException('Somente uma análise que falhou pode ser continuada.');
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
    return this.findOne(id, canReadFinancial);
  }

  async generate(
    month: number,
    lookbackDays = DEFAULT_LOOKBACK_DAYS,
    userId?: string,
    options: SupportAnalysisGenerateOptions = {},
    canReadFinancial = false,
  ) {
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new BadRequestException('Informe um mês entre 1 e 12.');
    if (!monthHasStarted(2026, month)) {
      throw new BadRequestException('Só é possível gerar meses de 2026 que já começaram.');
    }
    if (!SUPPORTED_LOOKBACK_DAYS.some((days) => days === lookbackDays)) {
      throw new BadRequestException('Selecione uma janela de histórico de 30, 60 ou 90 dias.');
    }
    if (Boolean(options.ixc_connection_id) !== Boolean(options.ixc_subject_id)) {
      throw new BadRequestException('Para analisar um assunto, selecione o assunto e a conexão IXC correspondente.');
    }
    const aiSettings = await this.resolveAnalysisSettings(options);
    const existing = await this.repository.findActiveForPeriod(2026, month, options.ixc_connection_id ?? null, options.ixc_subject_id ?? null, lookbackDays);
    if (existing) return existing;

    const report = await this.repository.create({
      id: randomUUID(), year: 2026, month, lookback_days: lookbackDays,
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
      status: IspSupportAnalysisStatus.RUNNING, started_at: report.started_at ?? new Date(),
      stage: collectionIsReady ? 'AI_ANALYSIS' : 'DISCOVER_SUBJECTS',
      error_message: null, completed_at: null,
    });
    if (!claim.count) return;
    try {
      let evidence = storedEvidence;
      const savedCheckpoint = reusableSupportCheckpoint(report.analysis_checkpoint);
      if (!evidence) {
        await this.repository.update(analysisId, {
          stage: 'DISCOVER_SUBJECTS', progress_current: 0,
          progress_detail: 'Listando os assuntos do IXC antes de coletar as O.S.',
        });
        const lookbackDays = report.lookback_days ?? DEFAULT_LOOKBACK_DAYS;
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
              schema_version: 'newnet-ixc-support-checkpoint/1',
              scope_signature: scopeSignature,
              subject_keys: subjectKeys,
              processed_subject_keys: [...processedSubjectKeys],
              raw_orders: rawOrders,
              queried_rows: queriedRows,
              deduplicated_rows: deduplicatedRows,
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
        if (report.ixc_subject_id) {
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
          const mainOrders = built.workOrders.filter((order) => order.connection_id === connection.id
            && (hasPeriodActivity(order) || order.status.trim().toUpperCase() === 'A'));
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

        const primaryOrders = built.workOrders.filter((order) => hasPeriodActivity(order) || order.status.trim().toUpperCase() === 'A');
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
        const historicalLinks = customerHistory.records.flatMap((record) => record.historical_orders.map((order) => ({ record, order })));
        const uniqueHistoryOrders = new Set(historicalLinks.map(({ order }) => `${order.connection_id}\u0000${order.id}`));
        const uniqueFollowups = new Set(historicalLinks.filter(({ order }) => order.relation_to_primary === 'opened_after_primary')
          .map(({ order }) => `${order.connection_id}\u0000${order.id}`));
        built.evidence.coverage.customer_history_order_count = uniqueHistoryOrders.size;
        built.evidence.coverage.customer_history_link_count = historicalLinks.length;
        built.evidence.coverage.customer_history_followup_order_count = uniqueFollowups.size;
        built.evidence.coverage.customer_history_query_rows = customerHistory.queried_rows;
        built.evidence.coverage.customer_history_deduplicated_rows = customerHistory.deduplicated_rows;
        built.evidence.coverage.customer_history_source_errors = customerHistory.source_errors;
        built.evidence.coverage.subject_catalog_errors = subjectCatalogErrors;
        built.evidence.coverage.structure_order_count = structureOrders.size;
        built.evidence.coverage.structure_query_rows = structureQueryRows;
        built.evidence.coverage.structure_deduplicated_rows = structureDeduplicatedRows;
        built.evidence.coverage.structure_source_errors = structureSourceErrors;
        built.evidence.coverage.complete = built.evidence.coverage.complete && customerHistory.complete
          && historySourceErrors === 0 && subjectCatalogErrors === 0 && structureSourceErrors === 0;
        built.evidence.coverage.errors = historySourceErrors + subjectCatalogErrors + structureSourceErrors;
        built.evidence.filters['extraction_cutoff_at'] = extractionCutoffAt;
        built.evidence.availability.customer_history = {
          available: customerHistory.available,
          source: customerHistory.available ? 'su_oss_chamado' : null,
          complete: customerHistory.complete,
          reason: customerHistory.complete
            ? `O.S. de todos os assuntos consultadas por id_cliente: ${lookbackDays} dias antes de cada O.S. principal e registros posteriores até a data de coleta.`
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
          progress_detail: `Coleta salva: ${evidence.coverage.monthly_order_count} O.S. com atividade no período, ${evidence.coverage.open_at_extraction_count} ainda abertas e ${evidence.coverage.customer_history_order_count} O.S. históricas únicas em ${evidence.coverage.customer_history_link_count} vínculos.`,
        });
      }

      if (evidence) {
        evidence.schema_version = '4.0';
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
        progress_detail: 'Nenhuma referência financeira foi encontrada nas O.S. consultadas.',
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
      stage: 'FINANCIAL_SCAN', progress_current: 0, progress_total: progressTotal,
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
    const canReuseOpenTitleCollection = savedFinancial?.schema_version === 'newnet-ixc-support-financial/1.1'
      && savedFinancial.title_selection?.scope === 'open_only';
    const customers = new Map<string, SupportAnalysisFinancialCustomer>(canReuseOpenTitleCollection
      ? savedFinancial.customers.map((customer) => [financialCustomerKey(customer), customer]) : []);

    for (let index = 0; index < groups.length; index += 1) {
      await this.assertRunning(analysisId);
      const group = groups[index];
      const key = `${group.connection_id}\u0000${group.id_cliente ?? `sem_cliente:${group.os_com_referencia_financeira[0]?.id_os ?? index}`}`;
      const saved = customers.get(key);
      if (saved?.status === 'complete') {
        await this.repository.update(analysisId, {
          stage: 'FINANCIAL_SCAN', progress_current: (index + 1) * progressScale,
          progress_total: progressTotal,
          progress_detail: `Consulta financeira ${index + 1}/${groups.length}: cliente ${group.id_cliente ?? 'ID ausente'} já coletado.`,
        });
        continue;
      }

      let customer: SupportAnalysisFinancialCustomer;
      if (!group.id_cliente || !/^[1-9]\d*$/.test(group.id_cliente)) {
        customer = financialCustomerFromScan(group,
          emptyFinancialQuery('no_customer_id'), emptyFinancialQuery('no_customer_id'));
      } else {
        const connection = connectionById.get(group.connection_id);
        if (!connection) {
          const limitation = connectionResolutionFailed
            ? 'Nenhuma conexão IXC ativa pôde ser resolvida para a consulta financeira.'
            : 'A conexão IXC usada na coleta principal não está ativa para a consulta financeira.';
          const unavailable = failedFinancialQuery(limitation);
          customer = financialCustomerFromScan(group, unavailable, unavailable);
        } else {
          try {
            let progressWarningLogged = false;
            let progressUpdateQueue = Promise.resolve();
            const tableProgress: Record<string, number> = { cliente_contrato: 0, fn_areceber: 0 };
            const onPageProgress = (pageProgress: FinancialReaderPageProgress) => {
              tableProgress[pageProgress.table] = Math.max(
                tableProgress[pageProgress.table] ?? 0,
                pageProgress.page_fraction,
              );
              const customerFraction = ((tableProgress['cliente_contrato'] ?? 0) + (tableProgress['fn_areceber'] ?? 0)) / 2;
              progressUpdateQueue = progressUpdateQueue.then(async () => {
                try {
                  await this.repository.update(analysisId, {
                    stage: 'FINANCIAL_SCAN',
                    progress_current: Math.min(progressTotal, index * progressScale + Math.floor(customerFraction * progressScale)),
                    progress_total: progressTotal,
                    progress_detail: `Consulta financeira ${index + 1}/${groups.length}: cliente ${group.id_cliente} · ${pageProgress.table} · página ${pageProgress.page} · ${pageProgress.unique_records} registro(s) único(s).`,
                  });
                } catch (error) {
                  await this.assertRunning(analysisId);
                  if (!progressWarningLogged) {
                    progressWarningLogged = true;
                    this.logger.warn(`O progresso da consulta financeira não pôde ser salvo para o cliente ${group.id_cliente}: ${(error as Error).message}`);
                  }
                }
              });
              return progressUpdateQueue;
            };
            const scan = await this.financialReader.collectCustomer(connection, group.id_cliente, onPageProgress);
            await progressUpdateQueue;
            customer = financialCustomerFromScan(group, scan.contracts, scan.titles);
          } catch {
            const unavailable = failedFinancialQuery('A consulta financeira foi interrompida antes de concluir; confira o acesso à conexão IXC e continue a execução.');
            customer = financialCustomerFromScan(group, unavailable, unavailable);
          }
        }
      }

      customers.set(key, customer);
      const financial = buildFinancialEvidence([...customers.values()], true, collectionAt);
      this.applyFinancialEvidence(evidence, financial);
      await this.repository.update(analysisId, {
        stage: 'FINANCIAL_SCAN', progress_current: (index + 1) * progressScale,
        progress_total: progressTotal,
        progress_detail: `Consulta financeira: cliente ${index + 1}/${groups.length} · ${group.id_cliente ?? 'ID ausente'} · ${customer.titulos.unique_records} títulos em aberto encontrados.`,
        evidence: evidence as object,
      });
    }
    return evidence;
  }

  private applyFinancialEvidence(evidence: SupportAnalysisEvidence, financial: SupportAnalysisFinancialEvidence) {
    evidence.quadro_financeiro_cliente = financial;
    evidence.availability.financial_data = {
      available: financial.status === 'complete' || financial.status === 'partial',
      source: financial.customers.length ? ['cliente_contrato', 'fn_areceber'] : null,
      complete: financial.status === 'complete' || financial.status === 'not_triggered',
      reason: financial.status === 'complete'
        ? 'Contratos e títulos consultados para todas as O.S. com referência financeira identificada.'
        : financial.status === 'partial'
          ? 'A consulta financeira ficou parcial; veja estados e limitações por cliente em quadro_financeiro_cliente.'
          : financial.status === 'not_authorized'
            ? 'A permissão ISP de consulta financeira não estava concedida; nenhuma tabela financeira foi consultada.'
            : 'Nenhuma referência financeira foi identificada nos registros de O.S. consultados.',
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
  if (checkpoint['schema_version'] !== 'newnet-ixc-support-ai-checkpoint/1'
    || !Array.isArray(checkpoint['batch_summaries'])
    || !checkpoint['batch_summaries'].every((item) => typeof item === 'string')) return null;
  return {
    schema_version: 'newnet-ixc-support-ai-checkpoint/1',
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
    ?? `sem_cliente:${customer.os_com_referencia_financeira[0]?.id_os ?? 'desconhecido'}`;
  return `${customer.connection_id}\u0000${customerPart}`;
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
