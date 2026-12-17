import { SupportAnalysisEvidence, SupportAnalysisOrder, SupportLifecycleField } from './support-analysis.types';

const LEGACY_TIMELINE_FIELDS: SupportLifecycleField[] = ['data_abertura', 'data_final', 'data_fechamento'];

/** Normaliza evidências salvas pelo contrato anterior sem reler o IXC. */
export function reusableSupportEvidence(value: unknown): SupportAnalysisEvidence | null {
  const saved = object(value);
  if (!saved || !object(saved['period']) || !object(saved['coverage'])
    || !Array.isArray(saved['connections']) || !Array.isArray(saved['customers'])
    || !Array.isArray(saved['cancellation_candidates']) || !Array.isArray(saved['orders'])) return null;

  if (saved['schema_version'] === '2.1' || saved['schema_version'] === '2.2' || saved['schema_version'] === '2.3') {
    const current = saved as unknown as SupportAnalysisEvidence;
    const valid = Array.isArray(current.recurrence_candidates)
      && current.orders.every((order) => typeof order.mensagem_sanitizada === 'string'
        && typeof order.resposta_sanitizada === 'string'
        && typeof order.analysis_included === 'boolean'
        && !!order.activity_in_month)
      && (current.schema_version !== '2.3' || !!current.customer_history && Array.isArray(current.customer_history.records));
    if (!valid) return null;
    return {
      ...current,
      schema_version: current.schema_version === '2.3' ? '2.3' : '2.2',
      financial_records: Array.isArray(current.financial_records) ? current.financial_records : [],
      customer_financial_summaries: Array.isArray(current.customer_financial_summaries) ? current.customer_financial_summaries : [],
      customer_contracts: (current.customer_contracts ?? []).map((contract) => ({
        ...contract,
        connection_id: contract.connection_id ?? null,
        id_cliente: contract.id_cliente ?? null,
        id_contrato: contract.id_contrato ?? null,
      })),
      orders: current.orders.map((order) => ({
        ...order,
        id_contrato_kit: order.id_contrato_kit ?? null,
        id_login: order.id_login ?? null,
        id_tecnico: order.id_tecnico ?? null,
        id_atendente: order.id_atendente ?? null,
        setor: order.setor ?? null,
        status_conexao: order.status_conexao ?? null,
        status_assinatura: order.status_assinatura ?? null,
        status_sla: order.status_sla ?? null,
        status_pesquisa_satisfacao: order.status_pesquisa_satisfacao ?? null,
      })),
      availability: {
        ...current.availability,
        financial_data: current.availability?.financial_data ?? { available: false, source: null, reason: 'Dados financeiros não foram coletados nesta evidência.' },
        customer_history: current.availability?.customer_history ?? { available: false, source: null, complete: false, reason: 'O histórico complementar por cliente não foi coletado nesta evidência.' },
      },
    };
  }
  if (saved['schema_version'] !== undefined) return null;

  const period = saved['period'] as Record<string, unknown>;
  const coverage = saved['coverage'] as Record<string, unknown>;
  const year = number(period['year'], 2026);
  const month = number(period['month'], 1);
  const start = string(period['start'], `${year}-${String(month).padStart(2, '0')}-01`);
  const end = string(period['end'], start);
  const endExclusive = addDay(end);
  const rawOrders = saved['orders'] as unknown[];
  if (!rawOrders.every((value) => {
    const order = object(value);
    return !!order && typeof order['id'] === 'string'
      && typeof order['mensagem_sanitizada'] === 'string'
      && typeof order['resposta_sanitizada'] === 'string';
  })) return null;

  const connectionRows = saved['connections'] as unknown[];
  const connections = connectionRows.map((value) => {
    const connection = object(value) ?? {};
    return {
      id: string(connection['id']),
      name: string(connection['name'], 'Conexão IXC'),
      provider_key: string(connection['provider_key'], 'ixc'),
      subjects: Array.isArray(connection['subjects']) ? connection['subjects'].map((value) => {
        const subject = object(value) ?? {};
        return {
          id: string(subject['id']),
          name: string(subject['name'], 'Assunto sem nome'),
          category: string(subject['category'], 'OUTROS') as SupportAnalysisEvidence['connections'][number]['subjects'][number]['category'],
          source_type: null,
        };
      }) : [],
    };
  });
  const connectionIds = [...new Set(connections.map((connection) => connection.id))].sort();
  const connectionRef = new Map(connectionIds.map((id, index) => [id, `CONN-${String(index + 1).padStart(3, '0')}`]));
  const technicianIds = [...new Set(rawOrders.flatMap((value) => {
    const id = object(value)?.['id_tecnico']; return typeof id === 'string' && id ? [id] : [];
  }))].sort();
  const teamIds = [...new Set(rawOrders.flatMap((value) => {
    const id = object(value)?.['setor']; return typeof id === 'string' && id ? [id] : [];
  }))].sort();
  const pseudonyms = (ids: string[], prefix: string) => new Map(ids.map((id, index) => [id, `${prefix}-${String(index + 1).padStart(4, '0')}`]));
  const technicianRef = pseudonyms(technicianIds, 'COLAB');
  const teamRef = pseudonyms(teamIds, 'EQUIPE');

  const orders: SupportAnalysisOrder[] = rawOrders.map((value) => {
    const old = object(value) ?? {};
    const connectionId = string(old['connection_id']);
    const id = string(old['id']);
    const dateFields = Object.fromEntries(LEGACY_TIMELINE_FIELDS.map((field) => [field, nullableString(old[field])])) as Record<SupportLifecycleField, string | null>;
    const opened = inRange(dateFields['data_abertura'], start, endExclusive);
    const closed = inRange(dateFields['data_fechamento'], start, endExclusive);
    const timeline = LEGACY_TIMELINE_FIELDS.flatMap((source_field) => {
      const timestamp = dateFields[source_field];
      return timestamp ? [{ source_field, timestamp }] : [];
    }).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    const idCliente = nullableString(old['id_cliente']);
    const clienteRef = nullableString(old['cliente_ref']);
    const evidenceRef = `${connectionRef.get(connectionId) ?? 'CONN-000'}:${id}`;
    return {
      connection_id: connectionId,
      connection_name: string(old['connection_name'], 'Conexão IXC'),
      id,
      evidence_ref: evidenceRef,
      id_cliente: idCliente,
      cliente_ref: clienteRef,
      entity_type: 'unknown',
      contract_kit_ref: null,
      access_login_ref: null,
      id_estrutura: null,
      physical_connection_id: null,
      source_order_type: null,
      source_open_origin: null,
      id_assunto: string(old['id_assunto']),
      assunto: string(old['assunto'], 'Assunto sem nome'),
      categoria: string(old['categoria'], 'OUTROS') as SupportAnalysisOrder['categoria'],
      data_abertura: dateFields['data_abertura'],
      data_hora_encaminhado: null,
      data_hora_assumido: null,
      data_hora_analise: null,
      data_fechamento: dateFields['data_fechamento'],
      data_inicio: null,
      data_hora_execucao: null,
      data_final: dateFields['data_final'],
      data_agenda: null,
      data_agenda_final: null,
      data_reservada: null,
      data_reagendar: null,
      data_prev_final: null,
      ultima_atualizacao: null,
      data_prazo_limite: null,
      status_atual: 'não disponível na evidência anterior',
      status_conexao: null,
      status_assinatura: null,
      status_sla: null,
      status_pesquisa_satisfacao: null,
      status_classification: 'unknown',
      status_as_of: 'não registrado na evidência anterior',
      status_at_period_end: null,
      status_at_period_end_availability: { available: false, reason: 'A evidência anterior não salvava snapshot de status.' },
      status_events: null,
      status_events_availability: { available: false, reason: 'A evidência anterior não salvava eventos de status.' },
      collected_by: [],
      activity_in_month: { opened, closed, changed: false, planned: false, changed_fields: [], planned_fields: [] },
      lifecycle_timeline: timeline,
      analysis_included: true,
      diagnosis: { cause_code: null, confirmed: false, source_diagnosis_id: null, source_detailed_diagnosis_id: null, availability: 'diagnosis_catalog_not_collected' },
      id_contrato_kit: nullableString(old['id_contrato_kit']) ? string(old['id_contrato_kit']) : null,
      id_login: nullableString(old['id_login']) ? string(old['id_login']) : null,
      id_tecnico: nullableString(old['id_tecnico']) ? string(old['id_tecnico']) : null,
      id_atendente: null,
      setor: nullableString(old['setor']) ? string(old['setor']) : null,
      reported_symptom: nullableString(old['mensagem_sanitizada']),
      technical_conclusion: null,
      actions: { items: [], availability: 'interaction_history_not_collected' },
      resolution: { technical_status: 'unknown', customer_confirmation: null, availability: 'customer_confirmation_not_collected' },
      id_tecnico_ref: nullableString(old['id_tecnico']) ? technicianRef.get(string(old['id_tecnico'])) ?? null : null,
      id_atendente_ref: null,
      setor_ref: nullableString(old['setor']) ? teamRef.get(string(old['setor'])) ?? null : null,
      solucao: null,
      justificativa_sla_atrasado: null,
      infrastructure: { pop_id: null, tower_id: null, ap_id: null, link_id: null, port_id: null, equipment_ids: [], incident_id: null, availability: 'infrastructure_and_incident_links_not_collected' },
      relationship: { parent_order_id: null, related_order_ids: [], duplicate_of: null, availability: 'relationships_not_collected' },
      cancellation: null,
      id_ticket: nullableString(old['id_ticket']),
      mensagem_sanitizada: string(old['mensagem_sanitizada']),
      resposta_sanitizada: string(old['resposta_sanitizada']),
    };
  });

  const normalizedCustomers = (saved['customers'] as unknown[]).map((value) => {
    const customer = object(value) ?? {};
    return {
      connection_id: string(customer['connection_id']),
      id_cliente: string(customer['id_cliente']),
      cliente_ref: string(customer['cliente_ref']),
      order_ids: Array.isArray(customer['order_ids']) ? customer['order_ids'].map(String) : [],
    };
  });
  const cancellationCandidates = (saved['cancellation_candidates'] as unknown[]).map((value) => {
    const candidate = object(value) ?? {};
    return {
      connection_id: string(candidate['connection_id']),
      id_cliente: string(candidate['id_cliente']),
      cliente_ref: string(candidate['cliente_ref']),
      cancellation_order_id: string(candidate['cancellation_order_id']),
      cancellation_subject_id: string(candidate['cancellation_subject_id']),
      cancellation_date: nullableString(candidate['cancellation_date']),
      preceding_order_ids: Array.isArray(candidate['preceding_order_ids']) ? candidate['preceding_order_ids'].map(String) : [],
    };
  });
  const dates = saved['by_date'];
  return {
    schema_version: '2.0',
    generated_at: 'não registrado na evidência anterior',
    timezone: 'America/Sao_Paulo',
    filters: { source_tables: ['su_oss_assunto', 'su_oss_chamado'], legacy_evidence: true },
    period: {
      year, month, start, end, end_exclusive: endExclusive,
      lookback_start: string(period['lookback_start'], start),
      lookback_days: number(period['lookback_days'], 90),
      lookahead_end: end, lookahead_days: 0,
    },
    coverage: {
      complete: false,
      connection_count: number(coverage['connection_count'], connections.length),
      subject_count: number(coverage['subject_count'], connections.reduce((sum, item) => sum + item.subjects.length, 0)),
      order_count: number(coverage['order_count'], orders.length),
      client_count: number(coverage['client_count'], normalizedCustomers.length),
      monthly_order_count: orders.filter((order) => order.activity_in_month.opened || order.activity_in_month.closed).length,
      lookback_order_count: number(coverage['lookback_order_count'], 0),
      followup_order_count: 0,
      queried_rows: number(coverage['order_count'], orders.length),
      exported_orders: orders.length,
      deduplicated_rows: 0,
      excluded_rows: 0,
      errors: 0,
      opened_in_month_count: orders.filter((order) => order.activity_in_month.opened).length,
      closed_in_month_count: orders.filter((order) => order.activity_in_month.closed).length,
      changed_in_month_count: 0,
      planned_in_month_count: 0,
      contract_rows_queried: 0,
      contract_rows_exported: 0,
      contract_source_errors: 0,
      non_finalized_snapshot_count: 0,
      open_at_extraction_count: 0,
      confirmed_reopened_count: null,
      confirmed_recurrence_count: null,
      counts_by_entity_type: { subscriber: 0, infrastructure: 0, test: 0, unknown: orders.length },
      customer_history_order_count: 0,
      customer_history_query_rows: 0,
      customer_history_deduplicated_rows: 0,
      customer_history_source_errors: 0,
    },
    availability: {
      os_fields: { available: true, source: 'su_oss_chamado' },
      status_events: { available: false, source: null, reason: 'A evidência anterior não salvava eventos de status.' },
      diagnosis_catalog: { available: false, source: null, reason: 'O catálogo de diagnósticos não foi consultado.' },
      incident_links: { available: false, source: null, reason: 'Vínculos com incidentes não foram consultados.' },
      financial_data: { available: false, source: null, reason: 'Faturas não foram consultadas nesta evidência.' },
      customer_contract_data: { available: false, source: null, reason: 'Snapshot contratual não foi coletado nesta evidência.' },
      physical_connection_id: { available: false, source_field: null, reason: 'A conexão IXC não é enlace físico.' },
      customer_history: { available: false, source: null, complete: false, reason: 'O histórico por cliente não foi coletado na evidência anterior.' },
    },
    connections,
    customers: normalizedCustomers,
    customer_history: { lookback_days: 60, available: false, complete: false, queried_rows: 0, deduplicated_rows: 0, source_errors: 0, records: [] },
    customer_contracts: [],
    financial_records: [],
    customer_financial_summaries: [],
    by_date: Array.isArray(dates) ? dates as SupportAnalysisEvidence['by_date'] : [],
    orders,
    cancellation_candidates: cancellationCandidates,
    recurrence_candidates: [],
  };
}

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function string(value: unknown, fallback = ''): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback;
}

function nullableString(value: unknown): string | null {
  return value === null || value === undefined || value === '' ? null : string(value);
}

function number(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function addDay(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return value;
  return new Date(date.getTime() + 86_400_000).toISOString().slice(0, 10);
}

function inRange(value: string | null, start: string, endExclusive: string): boolean {
  const date = value?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1]
    ?? (value?.match(/^(\d{2})\/(\d{2})\/(\d{4})/) ? `${value.slice(6, 10)}-${value.slice(3, 5)}-${value.slice(0, 2)}` : null);
  return !!date && date >= start && date < endExclusive;
}
