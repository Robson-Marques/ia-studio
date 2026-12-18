import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { IspSupportAnalysisStatus, AiProviderKind, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { IMessageBroker, MESSAGE_BROKER, QUEUES } from '../../../shared/broker/message-broker.interface';
import { processorsEnabled } from '../../automation/worker/processors.gate';
import { AiOrchestratorService } from '../../ai/orchestrator/ai-orchestrator.service';
import { LlmProviderService, ResolvedLlmConnection } from '../../ai/providers/llm-provider.service';
import { SupportAnalysisRepository } from './support-analysis.repository';
import { SupportAnalysisReader } from './support-analysis.reader';
import { reusableSupportEvidence } from './support-analysis.compat';
import type { IxcFinancialRecord, IxcSubject } from './support-analysis.reader';
import { addFinancialEvidence } from './support-analysis.finance';
import { appendCustomerHistoryRecurrenceCandidates, buildCustomerHistory, CustomerHistorySource } from './support-analysis.history';
import { AnalysisWorkOrder, buildEvidence, buildSubjectTotals, isoDate, monthBounds, splitWorkOrders } from './support-analysis.helpers';
import { buildMergePrompt, buildOrderBatchPrompt, SUPPORT_ANALYSIS_SYSTEM_PROMPT } from './support-analysis.prompts';
import { aggregateCustomerHistoryReviews, aggregateOrderReviews, emptyAnalysisResult, parseAndValidate, textByEvidenceRef } from './support-analysis.parser';
import { SafeIxcContract, SafeIxcOrder, SupportAnalysisCheckpoint, SupportAnalysisEvidence, SupportAnalysisGenerateOptions, SupportAnalysisJobData, SupportAnalysisReasoningEffort, SupportAnalysisResult } from './support-analysis.types';

const DEFAULT_MODEL: Partial<Record<AiProviderKind, string>> = {
  [AiProviderKind.OPENAI]: 'gpt-4o-mini',
  [AiProviderKind.ANTHROPIC]: 'claude-3-5-haiku',
};
const MAX_OUTPUT_TOKENS = 4_000;
const MAX_ANALYSIS_BATCH_CHARS = 12_000;
const LOOKBACK_MIN = 30;
const LOOKBACK_MAX = 180;

@Injectable()
export class SupportAnalysisService {
  private readonly logger = new Logger(SupportAnalysisService.name);

  constructor(
    private readonly repository: SupportAnalysisRepository,
    private readonly reader: SupportAnalysisReader,
    private readonly orchestrator: AiOrchestratorService,
    private readonly llm: LlmProviderService,
    @Inject(MESSAGE_BROKER) private readonly broker: IMessageBroker,
  ) {}

  list() { return this.repository.list(); }

  async delete(id: string) {
    const result = await this.repository.deleteTerminal(id);
    if (result.count) return { id, deleted: true };
    if (!await this.repository.findById(id)) throw new NotFoundException('Relatório mensal não encontrado.');
    throw new BadRequestException('Análises na fila ou em andamento não podem ser excluídas. Aguarde a conclusão.');
  }

  async listSubjects() {
    const sources = await this.reader.listSubjects();
    return sources.flatMap(({ connection, subjects }) => subjects.map((subject) => ({
      connection_id: connection.id,
      connection_name: connection.name,
      id: subject.id,
      name: subject.name,
      category: subject.category,
    })));
  }

  async findOne(id: string, canReadFinancial = false) {
    const item = await this.repository.findById(id);
    if (!item) throw new NotFoundException('Relatório mensal não encontrado.');
    if (item.include_financial_data && !canReadFinancial) throw new ForbiddenException('Este relatório inclui dados financeiros; solicite a permissão financeira ISP.');
    const { analysis_checkpoint: _checkpoint, ...publicItem } = item;
    const checkpoint = readCheckpoint(item.analysis_checkpoint);
    return {
      ...publicItem,
      ai_connection_id: publicItem.ai_connection_id ?? checkpoint?.connection_id ?? null,
      requested_model: publicItem.requested_model ?? checkpoint?.model ?? publicItem.model ?? null,
      reasoning_effort: publicItem.reasoning_effort ?? checkpoint?.reasoning_effort ?? null,
    };
  }

  async continueAnalysis(id: string, canReadFinancial = false) {
    const report = await this.repository.findById(id);
    if (!report) throw new NotFoundException('Relatório mensal não encontrado.');
    if (report.include_financial_data && !canReadFinancial) throw new ForbiddenException('A continuação deste relatório exige a permissão financeira ISP.');
    const checkpoint = readCheckpoint(report.analysis_checkpoint);
    const savedEvidence = reusableSupportEvidence(report.evidence);
    const canReuseEvidence = savedEvidence?.schema_version === '2.3';
    if (!(report.ai_connection_id ?? checkpoint?.connection_id)
      || !(report.requested_model ?? checkpoint?.model ?? report.model)) {
      throw new BadRequestException('Esta tentativa antiga não salvou conexão e modelo com segurança. Escolha as opções e use “Reanalisar com outra configuração”.');
    }
    const claim = await this.repository.transition(id, IspSupportAnalysisStatus.FAILED, {
      status: IspSupportAnalysisStatus.QUEUED, stage: 'QUEUED', error_message: null,
      completed_at: null, progress_detail: 'Continuação na fila.',
      ...(!canReuseEvidence ? { progress_current: 0, progress_total: 0 } : {}),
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

  async generate(month: number, lookbackDays = 90, userId?: string, options: SupportAnalysisGenerateOptions = {}) {
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new BadRequestException('Informe um mês entre 1 e 12.');
    const now = new Date();
    if (now.getUTCFullYear() < 2026 || (now.getUTCFullYear() === 2026 && month > now.getUTCMonth() + 1)) {
      throw new BadRequestException('Só é possível gerar meses de 2026 que já começaram.');
    }
    if (!Number.isInteger(lookbackDays) || lookbackDays < LOOKBACK_MIN || lookbackDays > LOOKBACK_MAX) {
      throw new BadRequestException(`A janela de reincidência deve ficar entre ${LOOKBACK_MIN} e ${LOOKBACK_MAX} dias.`);
    }
    if (Boolean(options.ixc_connection_id) !== Boolean(options.ixc_subject_id)) {
      throw new BadRequestException('Para analisar um assunto, selecione o assunto e a conexão IXC correspondente.');
    }
    const existing = await this.repository.findActiveForPeriod(2026, month);
    if (existing) return existing;

    const settings = await this.resolveAnalysisOptions(options);

    const report = await this.repository.create({
      id: randomUUID(), year: 2026, month, lookback_days: lookbackDays,
      include_financial_data: options.include_financial_data ?? false,
      status: IspSupportAnalysisStatus.QUEUED, stage: 'QUEUED', created_by: userId ?? null,
      ai_connection_id: settings.connection_id, requested_model: settings.model,
      reasoning_effort: settings.reasoning_effort,
      ixc_connection_id: options.ixc_connection_id ?? null,
      ixc_subject_id: options.ixc_subject_id ?? null,
      progress_detail: 'Na fila para consultar as conexões IXC.',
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

  async reanalyze(id: string, options: SupportAnalysisGenerateOptions, canReadFinancial = false) {
    const report = await this.repository.findById(id);
    if (!report) throw new NotFoundException('Relatório mensal não encontrado.');
    if (report.include_financial_data && !canReadFinancial) throw new ForbiddenException('A reanálise deste relatório exige a permissão financeira ISP.');
    if (report.status !== IspSupportAnalysisStatus.FAILED) {
      throw new BadRequestException('Somente uma análise que falhou pode ser reanalisada.');
    }
    if (!options.connection_id || !options.model) {
      throw new BadRequestException('Selecione a conexão e o modelo para reanalisar.');
    }
    const settings = await this.resolveAnalysisOptions(options);
    const savedEvidenceCandidate = reusableSupportEvidence(report.evidence);
    const savedEvidence = savedEvidenceCandidate?.schema_version === '2.3' ? savedEvidenceCandidate : null;
    const claim = await this.repository.transition(id, IspSupportAnalysisStatus.FAILED, {
      status: IspSupportAnalysisStatus.QUEUED,
      stage: savedEvidence ? 'AI_ANALYSIS' : 'QUEUED',
      error_message: null, completed_at: null, started_at: null,
      report: Prisma.DbNull, analysis_checkpoint: Prisma.DbNull,
      ai_connection_id: settings.connection_id, requested_model: settings.model,
      reasoning_effort: settings.reasoning_effort, model: settings.model,
      progress_current: 0,
      progress_total: savedEvidence ? splitWorkOrders(savedEvidence.orders.filter((order) => order.analysis_included).map((order) => ({
        ...order, mensagem: order.mensagem_sanitizada, mensagem_resposta: order.resposta_sanitizada,
      })), MAX_ANALYSIS_BATCH_CHARS).length : 0,
      progress_detail: savedEvidence
        ? `Reanálise da coleta IXC salva com ${settings.model}; lotes anteriores da IA serão recalculados.`
        : `Nova coleta IXC e análise na fila com ${settings.model}.`,
    });
    if (!claim.count) throw new BadRequestException('O relatório mudou de estado antes da reanálise. Atualize a tela.');
    try {
      const jobId = await this.broker.enqueue(QUEUES.ISP_SUPPORT_ANALYSIS, 'continue-month',
        { analysis_id: id } satisfies SupportAnalysisJobData, { jobId: randomUUID(), attempts: 1 });
      if (jobId.startsWith('inline:') && !processorsEnabled()) {
        throw new Error('A fila está indisponível nesta instalação.');
      }
    } catch {
      await this.repository.transition(id, IspSupportAnalysisStatus.QUEUED, {
        status: IspSupportAnalysisStatus.FAILED, stage: 'FAILED',
        error_message: 'Não foi possível enfileirar a reanálise. Confira a fila e tente novamente.',
        completed_at: new Date(),
      });
      throw new BadRequestException('Não foi possível enfileirar a reanálise.');
    }
    return this.findOne(id, canReadFinancial);
  }

  async process(analysisId: string): Promise<void> {
    const report = await this.repository.findById(analysisId);
    if (!report) return;
    const claim = await this.repository.transition(analysisId, IspSupportAnalysisStatus.QUEUED, {
      status: IspSupportAnalysisStatus.RUNNING, started_at: report.started_at ?? new Date(),
      error_message: null, completed_at: null,
    });
    if (!claim.count) return;
    try {
      let evidence = reusableSupportEvidence(report.evidence);
      if (evidence?.schema_version !== '2.3') evidence = null;
      let orders: AnalysisWorkOrder[];
      let monthlyOrders: SupportAnalysisEvidence['orders'];
      let analysisOrders: AnalysisWorkOrder[];
      if (evidence) {
        orders = evidence.orders.map((order) => ({
          ...order, mensagem: order.mensagem_sanitizada, mensagem_resposta: order.resposta_sanitizada,
        }));
        monthlyOrders = orders.filter((order) => order.activity_in_month.opened || order.activity_in_month.closed || order.activity_in_month.changed || order.activity_in_month.planned);
        analysisOrders = orders.filter((order) => order.analysis_included);
      } else {
        await this.repository.update(analysisId, {
          stage: 'DISCOVER_SUBJECTS', progress_current: 0,
          progress_detail: 'Listando primeiro os assuntos em cada conexão IXC.',
        });
        const bounds = monthBounds(report.year, report.month, report.lookback_days);
        const sources = await this.reader.listSubjects(analysisId, {
          ixc_connection_id: report.ixc_connection_id,
          ixc_subject_id: report.ixc_subject_id,
        });
        const selectedSubject = report.ixc_subject_id
          ? sources.flatMap((source) => source.subjects).find((subject) => subject.id === report.ixc_subject_id)
          : undefined;
        await this.repository.update(analysisId, { ixc_subject_name: selectedSubject?.name ?? null });
        const rawOrders: Array<{ connection_id: string; connection_name: string; subject_name: string; category: IxcSubject['category']; order: SafeIxcOrder }> = [];
        const contractSnapshots: Array<{ connection_id: string; connection_name: string; contract: SafeIxcContract }> = [];
        let contractRowsQueried = 0;
        let contractSourceErrors = 0;
        const seen = new Map<string, number>();
        let queriedRows = 0;
        let deduplicatedRows = 0;
        const totalSubjects = sources.reduce((sum, source) => sum + source.subjects.length, 0);
        let subjectCount = 0;
        for (const { connection, subjects } of sources) {
          for (const subject of subjects) {
            const scan = await this.reader.listRelevantOrders(analysisId, connection, subject, bounds.lookback_start, bounds.query_end_exclusive);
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
              rawOrders.push({ connection_id: connection.id, connection_name: connection.name, subject_name: subject.name, category: subject.category, order });
            }
            subjectCount += 1;
            await this.repository.update(analysisId, {
              progress_current: subjectCount, progress_total: totalSubjects,
              source_order_count: rawOrders.length,
              progress_detail: `Assunto ${subjectCount}/${totalSubjects}: ${connection.name} · ${subject.name} · ${rawOrders.length} O.S. encontradas.`,
            });
          }
        }

        // A tabela cliente_contrato já é consultada por cliente.planos no
        // atendimento. Aqui reunimos snapshots dos clientes presentes no recorte
        // para agrupar por plano; o estado atual não representa histórico.
        for (const { connection } of sources) {
          const reportClients = [...new Set(rawOrders
            .filter((item) => item.connection_id === connection.id && item.order.id_cliente)
            .map((item) => item.order.id_cliente!))];
          if (!reportClients.length) continue;
          try {
            const scan = await this.reader.listCustomerContracts(analysisId, connection, reportClients);
            contractRowsQueried += scan.queried_rows;
            contractSnapshots.push(...scan.contracts.map((contract) => ({
              connection_id: connection.id, connection_name: connection.name, contract,
            })));
          } catch (error) {
            contractSourceErrors += 1;
            this.logger.warn(`Snapshot de cliente_contrato indisponível na conexão ${connection.name}: ${(error as Error).message}`);
          }
        }

        const built = buildEvidence(report.year, report.month, report.lookback_days, sources, rawOrders, {
          queried_rows: queriedRows, deduplicated_rows: deduplicatedRows,
          contract_snapshots: contractSnapshots,
          contract_rows_queried: contractRowsQueried,
          contract_source_errors: contractSourceErrors,
        });
        evidence = built.evidence;
        orders = built.workOrders;
        monthlyOrders = built.monthlyOrders;
        analysisOrders = built.analysisOrders;
        const customerHistorySources: CustomerHistorySource[] = [];
        const subjectCatalogs = new Map<string, IxcSubject[]>();
        let customerHistorySourceErrors = 0;
        for (const { connection, subjects } of sources) {
          try {
            subjectCatalogs.set(connection.id, report.ixc_subject_id
              ? await this.reader.listSubjectCatalog(connection)
              : subjects);
          } catch (error) {
            customerHistorySourceErrors += 1;
            subjectCatalogs.set(connection.id, subjects);
            this.logger.warn(`Catálogo completo de assuntos indisponível para histórico em ${connection.name}: ${(error as Error).message}`);
          }
          const primaryIds = new Set(monthlyOrders
            .filter((order) => order.connection_id === connection.id)
            .map((order) => order.id));
          const primary = rawOrders
            .filter((item) => item.connection_id === connection.id && primaryIds.has(item.order.id))
            .map((item) => item.order);
          try {
            const scan = await this.reader.listCustomerHistoryOrders(analysisId, connection, primary);
            customerHistorySources.push({ connection_id: connection.id, orders: scan.orders, queried_rows: scan.queried_rows, deduplicated_rows: scan.deduplicated_rows });
            built.evidence.filters['customer_history_queried_rows'] = Number(built.evidence.filters['customer_history_queried_rows'] ?? 0) + scan.queried_rows;
            built.evidence.filters['customer_history_deduplicated_rows'] = Number(built.evidence.filters['customer_history_deduplicated_rows'] ?? 0) + scan.deduplicated_rows;
          } catch (error) {
            customerHistorySourceErrors += 1;
            customerHistorySources.push({ connection_id: connection.id, orders: [], queried_rows: 0, deduplicated_rows: 0, failed: true });
            this.logger.warn(`Histórico complementar indisponível na conexão ${connection.name}: ${(error as Error).message}`);
          }
        }
        const customerHistory = buildCustomerHistory(
          built.monthlyOrders as AnalysisWorkOrder[], customerHistorySources, subjectCatalogs, customerHistorySourceErrors,
        );
        built.evidence.customer_history = customerHistory;
        built.evidence.coverage.customer_history_order_count = new Set(customerHistory.records.flatMap((record) => record.historical_orders.map((order) => `${order.connection_id}\u0000${order.id}`))).size;
        built.evidence.coverage.customer_history_query_rows = customerHistory.queried_rows;
        built.evidence.coverage.customer_history_deduplicated_rows = customerHistory.deduplicated_rows;
        built.evidence.coverage.customer_history_source_errors = customerHistory.source_errors;
        built.evidence.availability.customer_history = {
          available: customerHistory.available,
          source: customerHistory.available ? 'su_oss_chamado' : null,
          complete: customerHistory.complete,
          reason: customerHistory.complete
            ? 'O.S. anteriores dos clientes principais foram consultadas em todos os assuntos, limitadas aos 60 dias antes da abertura e vinculadas por contrato/acesso quando disponíveis.'
            : customerHistory.source_errors
              ? 'A consulta complementar falhou em uma ou mais conexões ou no catálogo de assuntos; os históricos incompletos estão sinalizados em customer_history.records.'
              : 'Uma ou mais O.S. principais não têm id_cliente válido ou data_abertura válida; esses históricos estão sinalizados em customer_history.records.',
        };
        appendCustomerHistoryRecurrenceCandidates(built.evidence);
        evidence = built.evidence;
        let financialSourceError: string | null = report.include_financial_data
          ? null : 'O usuário não solicitou a inclusão financeira nesta execução.';
        const financialRecords: Array<{ connection_id: string; record: IxcFinancialRecord }> = [];
        if (report.include_financial_data) {
          try {
            for (const { connection } of sources) {
              const clients = [...new Set(built.evidence.cancellation_candidates
                .filter((candidate) => candidate.connection_id === connection.id)
                .map((candidate) => candidate.id_cliente))];
              if (!clients.length) continue;
              const scan = await this.reader.listCustomerFinancialRecords(
                analysisId, connection, clients, bounds.lookback_start, bounds.query_end_exclusive,
              );
              financialRecords.push(...scan.records.map((record) => ({ connection_id: connection.id, record })));
              built.evidence.filters['financial_queried_rows'] = Number(built.evidence.filters['financial_queried_rows'] ?? 0) + scan.queried_rows;
              built.evidence.filters['financial_deduplicated_rows'] = Number(built.evidence.filters['financial_deduplicated_rows'] ?? 0) + scan.deduplicated_rows;
            }
          } catch {
            financialSourceError = 'A consulta de fn_areceber falhou em uma conexão; os dados financeiros foram descartados para evitar um relatório parcial.';
            financialRecords.length = 0;
            this.logger.warn(`Fonte financeira incompleta na análise ${analysisId}; dados descartados.`);
          }
        }
        evidence = addFinancialEvidence(built.evidence, financialRecords, financialSourceError);
        await this.repository.update(analysisId, {
          stage: 'AI_ANALYSIS', progress_current: 0, progress_total: splitWorkOrders(analysisOrders, MAX_ANALYSIS_BATCH_CHARS).length,
          source_connection_count: built.evidence.coverage.connection_count,
          source_subject_count: built.evidence.coverage.subject_count,
          source_order_count: built.evidence.coverage.order_count,
          source_client_count: built.evidence.coverage.client_count,
          evidence: built.evidence as object, analysis_checkpoint: Prisma.DbNull,
          progress_detail: `Leitura concluída: ${built.evidence.coverage.monthly_order_count} O.S. com atividade no mês, ${built.evidence.coverage.lookback_order_count} de contexto anterior e ${built.evidence.coverage.followup_order_count} de acompanhamento.`,
        });
      }

      const storedEvidence = reusableSupportEvidence(report.evidence);
      const checkpoint = storedEvidence?.schema_version === '2.3' ? readCheckpoint(report.analysis_checkpoint) : null;
      const ai = analysisOrders.length
        ? await this.analyze(orders, analysisOrders, evidence, analysisId, checkpoint, report)
        : { result: emptyAnalysisResult(), model: null, promptTokens: 0, completionTokens: 0, costUsd: 0 };
      const reportValue = {
        ...ai.result,
        subject_totals: buildSubjectTotals(evidence.connections, monthlyOrders),
        cancellation_candidates: evidence.cancellation_candidates,
        recurrence_candidates: evidence.recurrence_candidates,
        customer_history_reviews: ai.result.customer_history_reviews,
      };
      await this.repository.update(analysisId, {
        status: IspSupportAnalysisStatus.COMPLETED, stage: 'COMPLETED',
        progress_current: splitWorkOrders(analysisOrders, MAX_ANALYSIS_BATCH_CHARS).length, progress_total: splitWorkOrders(analysisOrders, MAX_ANALYSIS_BATCH_CHARS).length,
        progress_detail: 'Relatório concluído.', report: reportValue as object,
        analysis_checkpoint: Prisma.DbNull,
        model: ai.model, prompt_tokens: ai.promptTokens, completion_tokens: ai.completionTokens, cost_usd: ai.costUsd,
        completed_at: new Date(), error_message: null,
      });
    } catch (error) {
      const message = safeError(error);
      this.logger.error(`Análise mensal ${analysisId} falhou: ${message}`);
      await this.repository.update(analysisId, {
        status: IspSupportAnalysisStatus.FAILED, stage: 'FAILED', error_message: message,
        completed_at: new Date(), progress_detail: 'A geração foi interrompida. Veja o motivo registrado.',
      });
    }
  }

  private async analyze(
    allOrders: AnalysisWorkOrder[], ordersToAnalyze: AnalysisWorkOrder[], evidence: SupportAnalysisEvidence, analysisId: string,
    saved: SupportAnalysisCheckpoint | null,
    report: { prompt_tokens: number; completion_tokens: number; cost_usd: number; ai_connection_id: string | null; requested_model: string | null; reasoning_effort: string | null },
  ) {
    const batches = splitWorkOrders(ordersToAnalyze, MAX_ANALYSIS_BATCH_CHARS);
    const resolved = saved
      ? await this.llm.resolveConnection(saved.connection_id)
      : report.ai_connection_id
        ? await this.llm.resolveConnection(report.ai_connection_id)
        : await this.orchestrator.resolve(DEFAULT_MODEL[AiProviderKind.OPENAI] as string);
    const model = saved?.model ?? report.requested_model ?? this.analysisModel(resolved);
    const reasoningEffort = saved?.reasoning_effort ?? asReasoningEffort(report.reasoning_effort) ?? undefined;
    const checkpoint: SupportAnalysisCheckpoint = saved ?? {
      version: 1, segments: [], model, connection_id: resolved.connection.id,
      ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
    };
    if (checkpoint.segments.length > batches.length) throw new Error('Progresso incompatível com os lotes salvos.');
    let promptTokens = report.prompt_tokens;
    let completionTokens = report.completion_tokens;
    let costUsd = report.cost_usd;
    const validIds = new Set([
      ...evidence.orders.map((order) => order.evidence_ref),
      ...evidence.customer_history.records.flatMap((record) => record.historical_orders.map((order) => order.evidence_ref)),
    ]);
    const validHistoryPairs = new Map(evidence.customer_history.records.map((record) => [
      record.primary_order_ref, new Set(record.historical_orders.map((order) => order.evidence_ref)),
    ]));
    const validRefs = new Set(evidence.customers.map((customer) => customer.cliente_ref).filter((value): value is string => !!value));
    const sourceText = textByEvidenceRef(allOrders);
    const cancellationById = new Map(evidence.cancellation_candidates.map((candidate) => [candidate.cancellation_order_id, {
      cliente_ref: candidate.cliente_ref, preceding_order_ids: candidate.preceding_order_ids,
    }]));
    const period = String(evidence.period.year) + '-' + String(evidence.period.month).padStart(2, '0');
    const save = async (detail: string, current: number, total: number) => {
      await this.repository.update(analysisId, {
        analysis_checkpoint: checkpoint as unknown as Prisma.InputJsonValue,
        model, prompt_tokens: promptTokens, completion_tokens: completionTokens, cost_usd: costUsd,
        progress_current: current, progress_total: total, progress_detail: detail,
      });
    };
    for (let index = checkpoint.segments.length; index < batches.length; index += 1) {
      const historyPrimaryRefs = new Set(batches[index]
        .filter((order) => (order as AnalysisWorkOrder & { _part?: string })._part?.startsWith('1/'))
        .map((order) => order.evidence_ref));
      const batchHistoryPairs = new Map([...validHistoryPairs].filter(([primaryRef]) => historyPrimaryRefs.has(primaryRef)));
      const result = await this.llm.chat(resolved, {
        model,
        messages: [
          { role: 'system', content: SUPPORT_ANALYSIS_SYSTEM_PROMPT },
          { role: 'user', content: buildOrderBatchPrompt(period, evidence, batches[index]) },
        ],
        temperature: 0.1, maxTokens: MAX_OUTPUT_TOKENS, reasoningEffort,
      });
      checkpoint.segments.push(parseAndValidate(
        result.content, validIds, validRefs, sourceText, cancellationById, batchHistoryPairs,
        new Set(batches[index].map((order) => order.evidence_ref)),
      ));
      promptTokens += result.usage.promptTokens;
      completionTokens += result.usage.completionTokens;
      costUsd += result.costUsd;
      await save('Análise com IA: lote ' + (index + 1) + '/' + batches.length + '.', index + 1, batches.length);
    }

    // Cada fusão concluída também é salva. Uma interrupção retoma a fila de fusão.
    if (!checkpoint.merge_queue) {
      checkpoint.merge_queue = checkpoint.segments.map((segment) => ({ ...segment, order_reviews: [] }));
      await save('Preparando consolidação dos lotes.', 0, Math.max(0, checkpoint.merge_queue.length - 1));
    }
    const mergeTotal = Math.max(0, checkpoint.segments.length - 1);
    while (checkpoint.merge_queue.length > 1) {
      const pair = checkpoint.merge_queue.slice(0, 2);
      const result = await this.llm.chat(resolved, {
        model,
        messages: [
          { role: 'system', content: SUPPORT_ANALYSIS_SYSTEM_PROMPT },
          { role: 'user', content: buildMergePrompt(period, pair) },
        ],
        temperature: 0.1, maxTokens: MAX_OUTPUT_TOKENS, reasoningEffort,
      });
      const merged = parseAndValidate(result.content, validIds, validRefs, sourceText, cancellationById, validHistoryPairs, new Set());
      checkpoint.merge_queue = [...checkpoint.merge_queue.slice(2), merged];
      promptTokens += result.usage.promptTokens;
      completionTokens += result.usage.completionTokens;
      costUsd += result.costUsd;
      await save('Consolidação: ' + (mergeTotal - checkpoint.merge_queue.length + 1) + '/' + mergeTotal + '.', mergeTotal - checkpoint.merge_queue.length + 1, mergeTotal);
    }
    const merged = checkpoint.merge_queue[0] ?? emptyAnalysisResult();
    return {
      result: {
        ...merged,
        order_reviews: aggregateOrderReviews(checkpoint.segments, allOrders),
        customer_history_reviews: aggregateCustomerHistoryReviews(checkpoint.segments),
      },
      model, promptTokens, completionTokens, costUsd,
    };
  }

  private analysisModel(resolved: ResolvedLlmConnection): string {
    const config = (resolved.connection.config ?? {}) as Record<string, unknown>;
    const configured = typeof config['default_model'] === 'string' && config['default_model']
      ? config['default_model']
      : typeof config['model'] === 'string' && config['model'] ? config['model'] : null;
    if (configured) return configured;
    // A conta Codex CLI deve respeitar o modelo padrão da própria assinatura;
    // modelos da API (ex.: gpt-4o-mini) não são necessariamente habilitados no CLI.
    if (resolved.transport === 'codex-cli') return 'default';
    return DEFAULT_MODEL[resolved.kind] ?? 'gpt-4o-mini';
  }

  private async resolveAnalysisOptions(options: SupportAnalysisGenerateOptions) {
    const resolved = options.connection_id
      ? await this.llm.resolveConnection(options.connection_id)
      : await this.orchestrator.resolve(DEFAULT_MODEL[AiProviderKind.OPENAI] as string);
    const model = options.model?.trim() || this.analysisModel(resolved);
    const config = (resolved.connection.config ?? {}) as Record<string, unknown>;
    const configuredEffort = asReasoningEffort(typeof config['default_reasoning_effort'] === 'string'
      ? config['default_reasoning_effort'] : null);
    const usableConfiguredEffort = configuredEffort && isEffortCompatible(resolved.connection.provider_key, model, configuredEffort)
      ? configuredEffort : undefined;
    const reasoningEffort = options.reasoning_effort
      ?? usableConfiguredEffort
      ?? (supportsReasoningEffort(resolved.connection.provider_key, model) ? 'low' : null);
    if (!/^[a-zA-Z0-9._:/-]{1,120}$/.test(model)
      || (model === 'default' && resolved.connection.provider_key !== 'codex-cli')) {
      throw new BadRequestException('Selecione um modelo válido para a conexão de IA.');
    }
    if (reasoningEffort && !supportsReasoningEffort(resolved.connection.provider_key, model)) {
      throw new BadRequestException('O nível de esforço está disponível para Codex CLI e modelos de raciocínio OpenAI (GPT-5/GPT-6/o-series).');
    }
    if (reasoningEffort && !isEffortCompatible(resolved.connection.provider_key, model, reasoningEffort)) {
      throw new BadRequestException('Este modelo OpenAI não oferece esforço extra alto. Escolha baixo, médio ou alto, ou selecione um modelo que aceite xhigh.');
    }
    return {
      connection_id: resolved.connection.id,
      model,
      reasoning_effort: reasoningEffort,
    };
  }

}

function supportsReasoningEffort(providerKey: string, model: string): boolean {
  return providerKey === 'codex-cli'
    || (providerKey === 'openai' && /^(gpt-[56]|o\d)/i.test(model));
}

function supportsOpenAiXhigh(model: string): boolean {
  return /^gpt-6(?:[.-]|$)/i.test(model)
    || /^gpt-5\.(?:[4-9]|[1-9]\d)(?:[.-]|$)/i.test(model);
}

function isEffortCompatible(providerKey: string, model: string, effort: SupportAnalysisReasoningEffort): boolean {
  if (!supportsReasoningEffort(providerKey, model)) return false;
  return effort !== 'xhigh' || providerKey === 'codex-cli' || supportsOpenAiXhigh(model);
}

function asReasoningEffort(value: string | null): SupportAnalysisReasoningEffort | null {
  return value === 'low' || value === 'medium' || value === 'high' || value === 'xhigh' ? value : null;
}

function readCheckpoint(value: Prisma.JsonValue | null): SupportAnalysisCheckpoint | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const checkpoint = value as unknown as SupportAnalysisCheckpoint;
  return checkpoint.version === 1 && Array.isArray(checkpoint.segments)
    && typeof checkpoint.model === 'string' && typeof checkpoint.connection_id === 'string'
    && (checkpoint.merge_queue === undefined || Array.isArray(checkpoint.merge_queue))
    ? checkpoint : null;
}

function safeError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'falha desconhecida';
  if (/insufficient_quota|usage limit|rate limit|quota|billing|credit balance|limit reached/i.test(message)) {
    return 'A conexão de IA recusou a análise por limite de uso ou cota. Confira os limites da conta ChatGPT/Codex CLI e tente novamente quando estiver disponível.';
  }
  if (message.includes('limite de paginação') || message.includes('limite seguro') || message.includes('atingiu 200000 O.S.')) return message.slice(0, 300);
  if (message.includes('formato inválido')) return 'A IA retornou um formato inválido. Nenhum relatório parcial foi marcado como concluído.';
  if (message.includes('fora dos filtros esperados') || message.includes('sem id, id_cliente ou id_assunto')) return message.slice(0, 300);
  if (message.includes('Nenhuma conexão IXC ativa')) return message;
  if (message.includes('Nenhuma conexão de IA ativa')) return 'Nenhuma conexão de IA está ativa. Ative uma conexão de IA antes de analisar os dados.';
  return 'Falha ao consultar o IXC ou analisar os dados. Confira a conexão de ERP, a fila do worker e a conexão de IA; depois gere uma nova versão.';
}
