import { IspSupportAnalysisStatus } from '@prisma/client';

export type SupportSubjectCategory = 'CANCELAMENTO' | 'RETIRADA_MATERIAL' | 'SINCRONIZACAO' | 'SUPORTE' | 'OUTROS';

export interface SupportAnalysisOrder {
  connection_id: string;
  connection_name: string;
  id: string;
  evidence_ref: string;
  id_cliente: string;
  cliente_ref: string;
  id_assunto: string;
  assunto: string;
  categoria: SupportSubjectCategory;
  data_abertura: string | null;
  data_fechamento: string | null;
  data_final: string | null;
  id_tecnico: string | null;
  setor: string | null;
  id_ticket: string | null;
  mensagem_sanitizada: string;
  resposta_sanitizada: string;
}

export interface SupportAnalysisEvidence {
  period: { year: number; month: number; start: string; end: string; lookback_start: string; lookback_days: number };
  coverage: { connection_count: number; subject_count: number; order_count: number; client_count: number; monthly_order_count: number; lookback_order_count: number };
  connections: Array<{ id: string; name: string; provider_key: string; subjects: Array<{ id: string; name: string; category: SupportSubjectCategory }> }>;
  customers: Array<{ connection_id: string; id_cliente: string; cliente_ref: string; order_ids: string[] }>;
  by_date: Array<{ date: string; order_ids: string[] }>;
  orders: SupportAnalysisOrder[];
  cancellation_candidates: Array<{ connection_id: string; id_cliente: string; cliente_ref: string; cancellation_order_id: string; cancellation_subject_id: string; cancellation_date: string | null; preceding_order_ids: string[] }>;
}

export interface SupportAnalysisResult {
  summary: string;
  order_reviews: SupportAnalysisOrderReview[];
  findings: Array<{ title: string; recorded_facts: string[]; hypotheses: string[]; evidence_ids: string[]; confidence: 'alta' | 'media' | 'baixa' }>;
  cancellation_cases: Array<{
    cliente_ref: string;
    cancellation_order_ids: string[];
    documented_reasons: Array<{ cancellation_order_id: string; reason: string }>;
    hypotheses: string[];
    preceding_order_ids: string[];
    evidence_ids: string[];
  }>;
  data_gaps: string[];
}

/** Progresso persistido após cada resposta válida da IA. */
export interface SupportAnalysisCheckpoint {
  version: 1;
  segments: SupportAnalysisResult[];
  merge_queue?: SupportAnalysisResult[];
  model: string;
  connection_id: string;
  reasoning_effort?: SupportAnalysisReasoningEffort;
}

export type SupportAnalysisReasoningEffort = 'low' | 'medium' | 'high' | 'xhigh';

export interface SupportAnalysisGenerateOptions {
  connection_id?: string;
  model?: string;
  reasoning_effort?: SupportAnalysisReasoningEffort;
  ixc_connection_id?: string;
  ixc_subject_id?: string;
}

export interface SupportAnalysisOrderReview {
  order_ref: string;
  problem_reported: string | null;
  actions_taken: string | null;
  outcome: string | null;
  recorded_facts: string[];
  hypotheses: string[];
  confidence: 'alta' | 'media' | 'baixa';
  review_status: 'analyzed' | 'not_returned';
}

export interface SupportAnalysisSubjectTotal {
  connection_id: string;
  connection_name: string;
  id_assunto: string;
  assunto: string;
  categoria: SupportSubjectCategory;
  quantidade: number;
}

export interface SupportAnalysisCancellationCandidate {
  connection_id: string;
  id_cliente: string;
  cliente_ref: string;
  cancellation_order_id: string;
  cancellation_subject_id: string;
  cancellation_date: string | null;
  preceding_order_ids: string[];
}

export interface SupportAnalysisJobData { analysis_id: string }

export interface SafeIxcOrder {
  id: string;
  id_cliente: string;
  id_assunto: string;
  status: string;
  data_abertura: string | null;
  data_fechamento: string | null;
  data_final: string | null;
  id_tecnico: string | null;
  setor: string | null;
  id_ticket: string | null;
  mensagem: string;
  mensagem_resposta: string;
}

export interface SupportAnalysisPublic {
  id: string;
  year: number;
  month: number;
  lookback_days: number;
  status: IspSupportAnalysisStatus;
  stage: string | null;
  progress_current: number;
  progress_total: number;
  progress_detail: string | null;
  source_connection_count: number;
  source_subject_count: number;
  source_order_count: number;
  source_client_count: number;
  ai_connection_id: string | null;
  requested_model: string | null;
  reasoning_effort: SupportAnalysisReasoningEffort | null;
  ixc_connection_id: string | null;
  ixc_subject_id: string | null;
  ixc_subject_name: string | null;
  evidence: SupportAnalysisEvidence | null;
  report: (SupportAnalysisResult & {
    subject_totals?: SupportAnalysisSubjectTotal[];
    cancellation_candidates?: SupportAnalysisCancellationCandidate[];
  }) | null;
  model: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number;
  error_message: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
}
