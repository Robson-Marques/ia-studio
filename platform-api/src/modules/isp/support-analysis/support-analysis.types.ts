export type SupportLifecycleField =
  | 'data_abertura' | 'data_hora_encaminhado' | 'data_hora_assumido' | 'data_hora_analise'
  | 'data_inicio' | 'data_hora_execucao' | 'data_final' | 'data_fechamento'
  | 'data_reagendar' | 'data_agenda' | 'data_agenda_final' | 'data_reservada'
  | 'data_prev_final' | 'data_prazo_limite' | 'ultima_atualizacao';

export type FieldAvailability = Record<string, 'present' | 'empty' | 'not_returned'>;

export interface SupportAnalysisCollectionCheckpoint {
  schema_version: 'newnet-ixc-support-checkpoint/2';
  scope_signature: string;
  subject_keys: string[];
  processed_subject_keys: string[];
  raw_orders: Array<{
    connection_id: string;
    connection_name: string;
    subject_name: string;
    order: SafeIxcOrder;
  }>;
  queried_rows: number;
  deduplicated_rows: number;
  discarded_nonfinal_status_rows: number;
}

export interface SupportAnalysisAiCheckpoint {
  schema_version: 'newnet-ixc-support-ai-checkpoint/2';
  batch_char_limit: number;
  merge_group_size: number;
  phase: 'batches' | 'merge';
  batch_summaries: string[];
  merge_input: string[];
  merge_output: string[];
  merge_index: number;
  completed_calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number;
}

export interface SupportAnalysisStructureOrder {
  connection_id: string;
  connection_name: string;
  source_fields: Record<string, unknown>;
  field_availability: FieldAvailability;
}

export interface SupportAnalysisOrder {
  connection_id: string;
  connection_name: string;
  id: string;
  evidence_ref: string;
  id_cliente: string | null;
  id_contrato_kit: string | null;
  id_login: string | null;
  id_estrutura: string | null;
  id_assunto: string | null;
  assunto: string;
  tipo: string | null;
  setor: string | null;
  id_tecnico: string | null;
  id_atendente: string | null;
  id_ticket: string | null;
  id_su_diagnostico: string | null;
  id_diagnostico_especifico: string | null;
  status: string;
  status_conexao: string | null;
  status_assinatura: string | null;
  status_sla: string | null;
  status_pesquisa_satisfacao: string | null;
  origem_os_aberta: string | null;
  mensagem: string;
  mensagem_resposta: string;
  solucao: string | null;
  justificativa_sla_atrasado: string | null;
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
  data_prazo_limite: string | null;
  ultima_atualizacao: string | null;
  collected_by: string[];
  activity_in_month: {
    opened: boolean;
    closed: boolean;
    changed_fields: SupportLifecycleField[];
    planned_fields: SupportLifecycleField[];
  };
  service_duration: {
    start_raw: string | null;
    end_raw: string | null;
    start_field: 'data_abertura';
    end_field: 'data_fechamento' | 'data_final' | null;
    valid: boolean;
    precision: 'second' | 'day' | null;
    duration_minutes: number | null;
    days: number | null;
    hours: number | null;
    minutes: number | null;
    exceptional: boolean;
    issue: 'missing_start' | 'missing_end' | 'invalid_date' | 'end_before_start' | null;
  };
  source_fields: Record<string, unknown>;
  field_availability: FieldAvailability;
}

export interface SupportAnalysisCustomerHistoryOrder {
  connection_id: string;
  id: string;
  evidence_ref: string;
  id_cliente: string;
  source_fields: Record<string, unknown>;
  field_availability: FieldAvailability;
  id_assunto: string | null;
  assunto: string | null;
  id_contrato_kit: string | null;
  id_login: string | null;
  data_abertura: string | null;
  data_fechamento: string | null;
  status_atual: string;
  relation_to_primary: 'opened_before_primary' | 'opened_during_primary';
  days_from_primary_opening: number | null;
  id_tecnico: string | null;
  id_atendente: string | null;
  setor: string | null;
  mensagem: string;
  resposta: string;
  solucao: string | null;
}

export interface SupportAnalysisCustomerHistoryLink {
  connection_id: string;
  primary_order_id: string;
  primary_order_ref: string;
  primary_id_cliente: string;
  primary_data_abertura: string | null;
  primary_data_fechamento: string | null;
  id_cliente: string;
  id_contrato_kit: string | null;
  id_login: string | null;
  window_start: string | null;
  window_end: string | null;
  extraction_cutoff_at: string;
  extraction_date_through: string;
  linked_historical_order_count: number;
  collection_status: 'available' | 'no_customer_id' | 'no_opening_date' | 'unavailable';
  limitation: string | null;
  historical_orders: SupportAnalysisCustomerHistoryOrder[];
}

export interface SupportAnalysisRelatedOrder {
  connection_id: string;
  connection_name: string;
  id: string;
  evidence_ref: string;
  id_cliente: string | null;
  id_contrato_kit: string | null;
  id_login: string | null;
  id_assunto: string | null;
  assunto: string | null;
  status: string;
  data_abertura: string | null;
  data_fechamento: string | null;
  mensagem: string;
  resposta: string;
  solucao: string | null;
  source_fields: Record<string, unknown>;
  field_availability: FieldAvailability;
  primary_order_refs: string[];
  link_assessment: 'same_contract' | 'same_login' | 'different_contract_and_login' | 'not_enough_fields';
}

export type SupportAnalysisFinancialQueryStatus = 'complete' | 'partial' | 'failed' | 'not_queried' | 'no_customer_id';

export interface SupportAnalysisFinancialRecord {
  id: string;
  id_cliente: string;
  source_fields: Record<string, unknown>;
  field_availability: FieldAvailability;
}

export interface SupportAnalysisFinancialQuery {
  status: SupportAnalysisFinancialQueryStatus;
  queried_rows: number;
  unique_records: number;
  deduplicated_rows: number;
  records: SupportAnalysisFinancialRecord[];
  limitation: string | null;
}

export interface SupportAnalysisFinancialOrderRef {
  connection_id: string;
  id_os: string;
  evidence_ref: string;
  section: 'ordens_principais_fechadas' | 'historico_tecnico_clientes' | 'cancelamentos_e_retiradas_relacionados';
  id_assunto: string | null;
  assunto: string | null;
  data_abertura: string | null;
  id_contrato_kit: string | null;
  id_login: string | null;
  id_receber: string | null;
  trigger_reasons: string[];
  related_primary_refs: string[];
}

export interface SupportAnalysisFinancialCustomer {
  connection_id: string;
  connection_name: string;
  id_cliente: string | null;
  status: 'complete' | 'partial' | 'failed' | 'no_customer_id';
  ordens_acionadoras: SupportAnalysisFinancialOrderRef[];
  os_relacionadas_do_cliente: SupportAnalysisFinancialOrderRef[];
  contratos: SupportAnalysisFinancialQuery;
  titulos: SupportAnalysisFinancialQuery;
  vinculos_os_titulo: Array<{
    os_ref: string;
    id_receber: string;
    titulo_localizado: boolean;
    id_contrato_do_titulo: string | null;
  }>;
  situacao_por_evento: Array<{
    os_ref: string;
    data_evento: string | null;
    financeira_na_data_do_evento: 'nao_reconstruivel_com_as_fontes_consultadas';
    motivo: string;
    motivos_do_gatilho: string[];
  }>;
  limitacoes: string[];
}

export interface SupportAnalysisFinancialEvidence {
  schema_version: 'newnet-ixc-support-financial/1.2';
  title_selection: {
    scope: 'open_only';
    filters: ReadonlyArray<{ field: string; operator: string; value: string }>;
    meaning: string;
  } | null;
  status: 'complete' | 'partial' | 'not_authorized' | 'not_triggered';
  collected_at: string;
  trigger_rule: string;
  trigger_order_count: number;
  customer_count: number;
  queried_contract_rows: number;
  queried_title_rows: number;
  unique_title_count: number;
  deduplicated_title_rows: number;
  payment_history: {
    available: false;
    source: null;
    reason: string;
  };
  customers: SupportAnalysisFinancialCustomer[];
  balance_by_due_date: {
    status: 'complete' | 'partial';
    as_of: string;
    overdue_open_amount: number;
    due_or_future_open_amount: number;
    missing_due_date_open_amount: number;
    overdue_open_title_count: number;
    due_or_future_open_title_count: number;
    missing_due_date_open_title_count: number;
    formula: string;
  } | null;
  limitations: string[];
}

export interface SupportAnalysisEvidence {
  schema_version: '3.0' | '4.0' | '5.0';
  generated_at: string;
  timezone: 'America/Sao_Paulo';
  filters: Record<string, unknown>;
  period: {
    year: number; month: number; start: string; end: string; end_exclusive: string;
    covered_start: string; covered_end: string; query_end_exclusive: string; period_complete: boolean;
    lookback_start: string; lookback_days: number;
  };
  coverage: {
    complete: boolean;
    connection_count: number;
    subject_count: number;
    order_count: number;
    client_count: number;
    monthly_order_count: number;
    queried_rows: number;
    exported_orders: number;
    deduplicated_rows: number;
    discarded_rows: number;
    discarded_nonfinal_status_rows: number;
    errors: number;
    subject_catalog_errors: number;
    opened_in_month_count: number;
    closed_in_month_count: number;
    other_date_marker_in_month_count: number;
    open_in_month_count: number;
    open_at_extraction_count: number;
    status_movement_count: null;
    current_status_counts: Record<string, number>;
    customer_history_order_count: number;
    customer_history_link_count: number;
    customer_history_followup_order_count: number;
    customer_history_query_rows: number;
    customer_history_deduplicated_rows: number;
    customer_history_source_errors: number;
    customer_history_during_execution_order_count: number;
    structure_order_count: number;
    structure_query_rows: number;
    structure_deduplicated_rows: number;
    structure_source_errors: number;
    related_cancellation_order_count: number;
    related_cancellation_query_rows: number;
    related_cancellation_source_errors: number;
    duration_metrics: {
      valid_order_count: number;
      full_timestamp_order_count: number;
      exceptional_order_count: number;
      invalid_date_order_count: number;
      missing_date_order_count: number;
      mean_duration_minutes: number | null;
      exceptional_threshold_days: number;
    };
  };
  availability: {
    os_fields: { available: true; source: 'su_oss_chamado' };
    status_events: { available: false; source: null; reason: string };
    diagnosis_catalog: { available: false; source: null; reason: string };
    customer_history: { available: boolean; source: 'su_oss_chamado' | null; complete: boolean; reason: string };
    financial_data?: { available: boolean; source: string[] | null; complete: boolean; reason: string };
  };
  connections: Array<{ id: string; name: string; provider_key: string; subjects: Array<{ id: string; name: string; source_type: string | null }> }>;
  customers: Array<{ connection_id: string; id_cliente: string; order_ids: string[] }>;
  customer_history: {
    lookback_days: number;
    followup_through_extraction: boolean;
    available: boolean;
    complete: boolean;
    queried_rows: number;
    deduplicated_rows: number;
    source_errors: number;
    records: SupportAnalysisCustomerHistoryLink[];
  };
  orders: SupportAnalysisOrder[];
  all_subject_catalogs: Array<{
    connection_id: string;
    collection_status: 'complete' | 'partial';
    limitation: string | null;
    subjects: Array<{ id: string; name: string; source_type: string | null; source_fields: Record<string, unknown> }>;
  }>;
  structure_orders: SupportAnalysisStructureOrder[];
  structure_collection: {
    available: boolean;
    queried_rows: number;
    deduplicated_rows: number;
    source_errors: number;
    limitation: string | null;
  };
  cancelamentos_e_retiradas_relacionados: {
    available: boolean;
    query_status: 'complete' | 'partial' | 'not_triggered';
    queried_rows: number;
    unique_records: number;
    deduplicated_rows: number;
    source_errors: number;
    records: SupportAnalysisRelatedOrder[];
    limitation: string | null;
  };
  quadro_financeiro_cliente?: SupportAnalysisFinancialEvidence;
}

export interface SupportAnalysisJobData { analysis_id: string }

export interface SupportAnalysisGenerateOptions {
  ixc_connection_id?: string;
  ixc_subject_id?: string;
  connection_id?: string;
  model?: string;
  reasoning_effort?: 'low' | 'medium' | 'high' | 'xhigh';
}

export interface SafeIxcOrder {
  id: string;
  source_fields?: Record<string, unknown>;
  id_cliente: string | null;
  id_assunto: string | null;
  status: string;
  status_conexao: string | null;
  status_assinatura: string | null;
  status_sla: string | null;
  status_pesquisa_satisfacao: string | null;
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
  id_atendente: string | null;
  setor: string | null;
  id_ticket: string | null;
  solucao: string | null;
  justificativa_sla_atrasado: string | null;
  mensagem: string;
  mensagem_resposta: string;
  collected_by: string[];
}
