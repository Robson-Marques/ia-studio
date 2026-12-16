import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { IspSupportAnalysisStatus, AiProviderKind } from '@prisma/client';
import { randomUUID } from 'crypto';
import { IMessageBroker, MESSAGE_BROKER, QUEUES } from '../../../shared/broker/message-broker.interface';
import { processorsEnabled } from '../../automation/worker/processors.gate';
import { AiOrchestratorService } from '../../ai/orchestrator/ai-orchestrator.service';
import { LlmProviderService, ResolvedLlmConnection } from '../../ai/providers/llm-provider.service';
import { SupportAnalysisRepository } from './support-analysis.repository';
import { SupportAnalysisReader } from './support-analysis.reader';
import type { IxcSubject } from './support-analysis.reader';
import { AnalysisWorkOrder, buildEvidence, buildSubjectTotals, monthBounds, splitWorkOrders } from './support-analysis.helpers';
import { buildMergePrompt, buildOrderBatchPrompt, SUPPORT_ANALYSIS_SYSTEM_PROMPT } from './support-analysis.prompts';
import { aggregateOrderReviews, emptyAnalysisResult, parseAndValidate, splitByJsonSize, textByEvidenceRef } from './support-analysis.parser';
import { SafeIxcOrder, SupportAnalysisJobData, SupportAnalysisResult } from './support-analysis.types';

const DEFAULT_MODEL: Partial<Record<AiProviderKind, string>> = {
  [AiProviderKind.OPENAI]: 'gpt-4o-mini',
  [AiProviderKind.ANTHROPIC]: 'claude-3-5-haiku',
};
const MAX_OUTPUT_TOKENS = 4_000;
const MAX_ANALYSIS_BATCH_CHARS = 12_000;
const MAX_MERGE_CHARS = 22_000;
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

  async findOne(id: string) {
    const item = await this.repository.findById(id);
    if (!item) throw new NotFoundException('Relatório mensal não encontrado.');
    return item;
  }

  async generate(month: number, lookbackDays = 90, userId?: string) {
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new BadRequestException('Informe um mês entre 1 e 12.');
    const now = new Date();
    if (now.getUTCFullYear() < 2026 || (now.getUTCFullYear() === 2026 && month > now.getUTCMonth() + 1)) {
      throw new BadRequestException('Só é possível gerar meses de 2026 que já começaram.');
    }
    if (!Number.isInteger(lookbackDays) || lookbackDays < LOOKBACK_MIN || lookbackDays > LOOKBACK_MAX) {
      throw new BadRequestException(`A janela de reincidência deve ficar entre ${LOOKBACK_MIN} e ${LOOKBACK_MAX} dias.`);
    }
    const existing = await this.repository.findActiveForPeriod(2026, month);
    if (existing) return existing;

    const report = await this.repository.create({
      id: randomUUID(), year: 2026, month, lookback_days: lookbackDays,
      status: IspSupportAnalysisStatus.QUEUED, stage: 'QUEUED', created_by: userId ?? null,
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

  async process(analysisId: string): Promise<void> {
    const report = await this.repository.findById(analysisId);
    if (!report || report.status === IspSupportAnalysisStatus.COMPLETED) return;
    await this.repository.update(analysisId, {
      status: IspSupportAnalysisStatus.RUNNING, stage: 'DISCOVER_SUBJECTS',
      started_at: new Date(), progress_current: 0, progress_detail: 'Listando primeiro os assuntos em cada conexão IXC.',
    });
    try {
      const bounds = monthBounds(report.year, report.month, report.lookback_days);
      const sources = await this.reader.listSubjects(analysisId);
      const rawOrders: Array<{ connection_id: string; connection_name: string; subject_name: string; category: IxcSubject['category']; order: SafeIxcOrder }> = [];
      const seen = new Set<string>();
      const totalSubjects = sources.reduce((sum, source) => sum + source.subjects.length, 0);
      let subjectCount = 0;
      for (const { connection, subjects } of sources) {
        for (const subject of subjects) {
          const rows = await this.reader.listFinalizedOrders(analysisId, connection, subject, bounds.lookback_start, bounds.end_exclusive);
          for (const order of rows) {
            const key = `${connection.id}\u0000${order.id}`;
            if (seen.has(key)) continue;
            seen.add(key);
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

      const built = buildEvidence(report.year, report.month, report.lookback_days, sources, rawOrders);
      await this.repository.update(analysisId, {
        stage: 'AI_ANALYSIS', progress_current: 0, progress_total: splitWorkOrders(built.workOrders, MAX_ANALYSIS_BATCH_CHARS).length,
        source_connection_count: built.evidence.coverage.connection_count,
        source_subject_count: built.evidence.coverage.subject_count,
        source_order_count: built.evidence.coverage.order_count,
        source_client_count: built.evidence.coverage.client_count,
        evidence: built.evidence as object,
        progress_detail: `Leitura concluída: ${built.evidence.coverage.monthly_order_count} O.S. no mês e ${built.evidence.coverage.lookback_order_count} na janela anterior. Preparando análise por IA.`,
      });

      const ai = built.workOrders.length
        ? await this.analyze(built.workOrders, built.evidence, analysisId)
        : { result: emptyAnalysisResult(), model: null, promptTokens: 0, completionTokens: 0, costUsd: 0 };
      const reportValue = {
        ...ai.result,
        subject_totals: buildSubjectTotals(built.evidence.connections, built.monthlyOrders),
        cancellation_candidates: built.evidence.cancellation_candidates,
      };
      await this.repository.update(analysisId, {
        status: IspSupportAnalysisStatus.COMPLETED, stage: 'COMPLETED',
        progress_current: splitWorkOrders(built.workOrders, MAX_ANALYSIS_BATCH_CHARS).length, progress_total: splitWorkOrders(built.workOrders, MAX_ANALYSIS_BATCH_CHARS).length,
        progress_detail: 'Relatório concluído.', report: reportValue as object,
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

  private async analyze(orders: AnalysisWorkOrder[], evidence: Awaited<ReturnType<typeof buildEvidence>>['evidence'], analysisId: string) {
    const batches = splitWorkOrders(orders, MAX_ANALYSIS_BATCH_CHARS);
    const resolved = await this.orchestrator.resolve(DEFAULT_MODEL[AiProviderKind.OPENAI] as string);
    const model = this.analysisModel(resolved);
    const segmentReports: SupportAnalysisResult[] = [];
    let promptTokens = 0;
    let completionTokens = 0;
    let costUsd = 0;
    const validIds = new Set(evidence.orders.map((order) => order.evidence_ref));
    const validRefs = new Set(evidence.customers.map((customer) => customer.cliente_ref));
    const sourceText = textByEvidenceRef(orders);
    const cancellationById = new Map(evidence.cancellation_candidates.map((candidate) => [candidate.cancellation_order_id, {
      cliente_ref: candidate.cliente_ref,
      preceding_order_ids: candidate.preceding_order_ids,
    }]));
    for (let index = 0; index < batches.length; index += 1) {
      const result = await this.llm.chat(resolved, {
        model,
        messages: [
          { role: 'system', content: SUPPORT_ANALYSIS_SYSTEM_PROMPT },
          { role: 'user', content: buildOrderBatchPrompt(`2026-${String(evidence.period.month).padStart(2, '0')}`, evidence, batches[index]) },
        ],
        temperature: 0.1,
        maxTokens: MAX_OUTPUT_TOKENS,
      });
      segmentReports.push(parseAndValidate(
        result.content,
        validIds,
        validRefs,
        sourceText,
        cancellationById,
        new Set(batches[index].map((order) => order.evidence_ref)),
      ));
      promptTokens += result.usage.promptTokens;
      completionTokens += result.usage.completionTokens;
      costUsd += result.costUsd;
      await this.repository.update(analysisId, {
        progress_current: index + 1, progress_total: batches.length,
        prompt_tokens: promptTokens, completion_tokens: completionTokens, cost_usd: costUsd,
        progress_detail: `Análise com IA: lote ${index + 1}/${batches.length}.`,
      });
    }

    let mergeInput: SupportAnalysisResult[] = segmentReports.map((segment) => ({ ...segment, order_reviews: [] }));
    while (mergeInput.length > 1 || JSON.stringify(mergeInput).length > MAX_MERGE_CHARS) {
      const groups = splitByJsonSize(mergeInput, MAX_MERGE_CHARS);
      const next: SupportAnalysisResult[] = [];
      for (const group of groups) {
        if (groups.length === 1 && group.length === 1) break;
        const result = await this.llm.chat(resolved, {
          model,
          messages: [
            { role: 'system', content: SUPPORT_ANALYSIS_SYSTEM_PROMPT },
            { role: 'user', content: buildMergePrompt(`2026-${String(evidence.period.month).padStart(2, '0')}`, group) },
          ],
          temperature: 0.1,
          maxTokens: MAX_OUTPUT_TOKENS,
        });
        const allIds = new Set(evidence.orders.map((order) => order.evidence_ref));
        const allRefs = new Set(evidence.customers.map((customer) => customer.cliente_ref));
        next.push(parseAndValidate(
          result.content,
          allIds,
          allRefs,
          sourceText,
          cancellationById,
          new Set(),
        ));
        promptTokens += result.usage.promptTokens;
        completionTokens += result.usage.completionTokens;
        costUsd += result.costUsd;
      }
      if (!next.length) break;
      mergeInput = next;
    }
    const merged = mergeInput[0] ?? emptyAnalysisResult();
    return {
      result: { ...merged, order_reviews: aggregateOrderReviews(segmentReports, orders) },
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
