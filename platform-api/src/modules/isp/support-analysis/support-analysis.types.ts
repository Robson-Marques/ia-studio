import { IspSupportAnalysisStatus } from '@prisma/client';

export type SupportSubjectCategory = 'CANCELAMENTO' | 'RETIRADA_MATERIAL' | 'SINCRONIZACAO' | 'SUPORTE' | 'OUTROS';
export type SupportEntityType = 'subscriber' | 'infrastructure' | 'test' | 'unknown';
export type SupportLifecycleField =
  | 'data_abertura' | 'data_hora_encaminhado' | 'data_hora_assumido' | 'data_hora_analise'
  | 'data_inicio' | 'data_hora_execucao' | 'data_final' | 'data_fechamento'
  | 'data_reagendar' | 'data_agenda' | 'data_agenda_final' | 'data_reservada'
  | 'data_prev_final' | 'data_prazo_limite' | 'ultima_atualizacao';

export interface SupportAnalysisOrder {
  connection_id: string;
  connection_name: string;
  id: string;
  evidence_ref: string;
  id_cliente: string | null;
  cliente_ref: string | null;
  entity_type: SupportEntityType;
  contract_kit_ref: string | null;
  access_login_ref: string | null;
  id_estrutura: string | null;
  physical_connection_id: null;
  source_order_type: string | null;
  source_open_origin: string | null;
  id_assunto: string;
  assunto: string;
  categoria: SupportSubjectCategory;
  data_abertura: string | null;
  data_hora_encaminhado: string | null;
  data_hora_assumido: string | null;
  data_hora_analise: string | null;
  data_fechamento: string | null;
  data_inicio: string | null;
  data_hora_execucao: string | null;
  data_final: string | null;
  data_agenda: string | null;
  data_agenda_final: string | null;
  data_reservada: string | null;
  data_reagendar: string | null;
  data_prev_final: string | null;
  ultima_atualizacao: string | null;
  data_prazo_limite: string | null;
  status_atual: string;
  status_classification: 'open' | 'finalized' | 'other' | 'unknown';
  status_as_of: string;
  status_at_period_end: null;
  status_at_period_end_availability: { available: false; reason: string };
  status_events: null;
  status_events_availability: { available: false; reason: string };
  collected_by: string[];
  activity_in_month: {
    opened: boolean;
    closed: boolean;
    changed: boolean;
    planned: boolean;
    changed_fields: SupportLifecycleField[];
    planned_fields: SupportLifecycleField[];
  };
  lifecycle_timeline: Array<{ source_field: SupportLifecycleField; timestamp: string }>;
  analysis_included: boolean;
  diagnosis: {
    cause_code: null;
    confirmed: false;
    source_diagnosis_id: string | null;
    source_detailed_diagnosis_id: string | null;
    availability: 'diagnosis_catalog_not_collected';
  };
  reported_symptom: string | null;
  technical_conclusion: string | null;
  actions: { items: unknown[]; availability: 'interaction_history_not_collected' };
  resolution: {
    technical_status: 'unknown';
    customer_confirmation: null;
    availability: 'customer_confirmation_not_collected';
  };
  id_tecnico_ref: string | null;
  setor_ref: string | null;
  infrastructure: {
    pop_id: null;
    tower_id: null;
    ap_id: null;
    link_id: null;
    port_id: null;
    equipment_ids: string[];
    incident_id: null;
    availability: 'infrastructure_and_incident_links_not_collected';
  };
  relationship: { parent_order_id: null; related_order_ids: string[]; duplicate_of: null; availability: 'relationships_not_collected' };
  cancellation: null;
  id_ticket: string | null;
  mensagem_sanitizada: string;
  resposta_sanitizada: string;
}

export interface SupportAnalysisEvidence {
  schema_version: '2.0' | '2.1';
  generated_at: string;
  timezone: 'America/Sao_Paulo';
  filters: Record<string, unknown>;
  period: { year: number; month: number; start: string; end: string; end_exclusive: string; lookback_start: string; lookback_days: number; lookahead_end: string; lookahead_days: number };
  coverage: {
    complete: boolean;
    connection_count: number;
    subject_count: number;
    order_count: number;
    client_count: number;
    monthly_order_count: number;
    lookback_order_count: number;
    followup_order_count: number;
    queried_rows: number;
    exported_orders: number;
    deduplicated_rows: number;
    excluded_rows: number;
    errors: number;
    opened_in_month_count: number;
    closed_in_month_count: number;
    changed_in_month_count: number;
    planned_in_month_count: number;
    contract_rows_queried: number;
    contract_rows_exported: number;
    contract_source_errors: number;
    non_finalized_snapshot_count: number;
    open_at_extraction_count: number;
    confirmed_reopened_count: null;
    confirmed_recurrence_count: null;
    counts_by_entity_type: Record<SupportEntityType, number>;
  };
  availability: {
    os_fields: { available: true; source: 'su_oss_chamado' };
    status_events: { available: false; source: null; reason: string };
    diagnosis_catalog: { available: false; source: null; reason: string };
    incident_links: { available: false; source: null; reason: string };
    financial_data: { available: false; source: null; reason: string };
    customer_contract_data: { available: boolean; source: 'cliente_contrato' | null; reason: string };
    physical_connection_id: { available: false; source_field: null; reason: string };
  };
  connections: Array<{ id: string; name: string; provider_key: string; subjects: Array<{ id: string; name: string; category: SupportSubjectCategory; source_type: string | null }> }>;
  customers: Array<{ connection_id: string; id_cliente: string; cliente_ref: string; order_ids: string[] }>;
  customer_contracts: Array<{
    connection_ref: string;
    cliente_ref: string;
    contract_ref: string;
    plan_name: string | null;
    contract_status: string | null;
    internet_status: string | null;
    activation_date: string | null;
    status_as_of: string;
  }>;
  by_date: Array<{ date: string; order_ids: string[] }>;
  orders: SupportAnalysisOrder[];
  cancellation_candidates: Array<{ connection_id: string; id_cliente: string; cliente_ref: string; cancellation_order_id: string; cancellation_subject_id: string; cancellation_date: string | null; preceding_order_ids: string[] }>;
  recurrence_candidates: Array<{
    connection_id: string;
    order_ref: string;
    related_order_ref: string;
    customer_ref: string;
    window_days: 7 | 15 | 30;
    rule: 'same_customer_and_subject_after_recorded_close';
    confirmed: false;
    symptom_match: 'not_assessed';
  }>;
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
  id_cliente: string | null;
  id_assunto: string;
  status: string;
  tipo: string | null;
  subject_type: string | null;
  origem_os_aberta: string | null;
  id_contrato_kit: string | null;
  id_login: string | null;
  id_estrutura: string | null;
  id_su_diagnostico: string | null;
  id_diagnostico_especifico: string | null;
  data_abertura: string | null;
  data_hora_encaminhado: string | null;
  data_hora_assumido: string | null;
  data_hora_analise: string | null;
  data_fechamento: string | null;
  data_final: string | null;
  ultima_atualizacao: string | null;
  data_inicio: string | null;
  data_hora_execucao: string | null;
  data_agenda: string | null;
  data_agenda_final: string | null;
  data_reservada: string | null;
  data_reagendar: string | null;
  data_prev_final: string | null;
  data_prazo_limite: string | null;
  id_tecnico: string | null;
  setor: string | null;
  id_ticket: string | null;
  mensagem: string;
  mensagem_resposta: string;
  collected_by: string[];
}

export interface SafeIxcContract {
  id: string;
  id_cliente: string;
  plan_name: string | null;
  contract_status: string | null;
  internet_status: string | null;
  activation_date: string | null;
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
    recurrence_candidates?: SupportAnalysisEvidence['recurrence_candidates'];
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
