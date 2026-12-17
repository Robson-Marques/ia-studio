import { SupportAnalysisEvidence, SupportAnalysisOrder, SupportAnalysisSubjectTotal, SupportSubjectCategory, SafeIxcContract, SafeIxcOrder, SupportLifecycleField } from './support-analysis.types';
import type { IxcConnectionSubjects } from './support-analysis.reader';

export interface AnalysisWorkOrder extends SupportAnalysisOrder {
  mensagem: string;
  mensagem_resposta: string;
}

const CHANGED_FIELDS: SupportLifecycleField[] = [
  'ultima_atualizacao', 'data_hora_encaminhado', 'data_hora_assumido', 'data_hora_analise',
  'data_inicio', 'data_hora_execucao', 'data_final', 'data_reagendar',
];
const PLANNED_FIELDS: SupportLifecycleField[] = [
  'data_agenda', 'data_agenda_final', 'data_reservada', 'data_prev_final', 'data_prazo_limite',
];
const TIMELINE_FIELDS: SupportLifecycleField[] = [
  'data_abertura', 'data_hora_encaminhado', 'data_hora_assumido', 'data_hora_analise',
  'data_inicio', 'data_hora_execucao', 'data_final', 'data_fechamento', 'data_reagendar',
  'data_agenda', 'data_agenda_final', 'data_reservada', 'data_prev_final', 'data_prazo_limite',
  'ultima_atualizacao',
];

export function isoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}

export function monthBounds(year: number, month: number, lookbackDays: number) {
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const nextMonthStart = new Date(Date.UTC(year, month, 1));
  const monthEnd = new Date(nextMonthStart.getTime() - 86_400_000);
  const extractionDate = dateInSaoPaulo(new Date());
  const extractionDayAfter = new Date(Date.parse(`${extractionDate}T00:00:00Z`) + 86_400_000);
  const maxLookaheadExclusive = new Date(nextMonthStart.getTime() + 30 * 86_400_000);
  const lookaheadEndExclusive = new Date(Math.min(extractionDayAfter.getTime(), maxLookaheadExclusive.getTime()));
  // Mantém a janela completa mesmo em janeiro: o contexto pode começar no ano anterior.
  const lookbackStart = new Date(monthStart.getTime() - lookbackDays * 86_400_000);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const lookaheadEnd = new Date(lookaheadEndExclusive.getTime() - 86_400_000);
  return {
    start: iso(monthStart),
    end: iso(monthEnd),
    end_exclusive: iso(nextMonthStart),
    lookback_start: iso(lookbackStart),
    lookahead_end: iso(lookaheadEnd),
    query_end_exclusive: iso(lookaheadEndExclusive),
    lookahead_days: Math.max(0, Math.round((lookaheadEndExclusive.getTime() - nextMonthStart.getTime()) / 86_400_000)),
  };
}

function dateInSaoPaulo(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values['year']}-${values['month']}-${values['day']}`;
}

export function buildEvidence(
  year: number,
  month: number,
  lookbackDays: number,
  sources: IxcConnectionSubjects[],
  rawOrders: Array<{ connection_id: string; connection_name: string; subject_name: string; category: SupportSubjectCategory; order: SafeIxcOrder }>,
  scanTotals: {
    queried_rows: number;
    deduplicated_rows: number;
    contract_snapshots: Array<{ connection_id: string; connection_name: string; contract: SafeIxcContract }>;
    contract_rows_queried: number;
    contract_source_errors: number;
  },
) {
  const clientKeys = [...new Set(rawOrders.flatMap(({ connection_id, order }) => order.id_cliente ? [`${connection_id}\u0000${order.id_cliente}`] : []))].sort();
  const clientRef = new Map(clientKeys.map((key) => [key, key.replace('\u0000', ':')]));
  const connectionKeys = [...new Set(sources.map(({ connection }) => connection.id))].sort();
  const connectionRef = new Map(connectionKeys.map((key) => [key, key]));
  const bounds = monthBounds(year, month, lookbackDays);
  const pseudonyms = (values: Array<string | null>, prefix: string) => new Map(
    [...new Set(values.filter((value): value is string => !!value))].sort()
      .map((value, index) => [value, `${prefix}-${String(index + 1).padStart(4, '0')}`]),
  );
  const collaboratorRefs = pseudonyms(rawOrders.flatMap(({ order }) => [order.id_tecnico, order.id_atendente]), 'COLAB');
  const teamRefs = pseudonyms(rawOrders.map(({ order }) => order.setor), 'EQUIPE');
  const contractKitRefs = new Map(rawOrders.flatMap(({ connection_id, order }) => order.id_contrato_kit
    ? [[`${connection_id}\u0000${order.id_contrato_kit}`, `${connection_id}:${order.id_contrato_kit}`] as const] : []));
  const contractRefs = new Map(scanTotals.contract_snapshots.map(({ connection_id, contract }) => [
    `${connection_id}\u0000${contract.id}`, `${connection_id}:${contract.id}`,
  ]));
  const loginRefs = new Map(rawOrders.flatMap(({ connection_id, order }) => order.id_login
    ? [[`${connection_id}\u0000${order.id_login}`, `${connection_id}:${order.id_login}`] as const] : []));
  const generatedAt = new Date().toISOString();
  const orders: AnalysisWorkOrder[] = rawOrders.map(({ connection_id, connection_name, subject_name, category, order }) => {
    const opened = inMonth(order.data_abertura, bounds.start, bounds.end_exclusive);
    const closed = inMonth(order.data_fechamento, bounds.start, bounds.end_exclusive);
    const changedFields = CHANGED_FIELDS.filter((field) => inMonth(order[field], bounds.start, bounds.end_exclusive));
    const plannedFields = PLANNED_FIELDS.filter((field) => inMonth(order[field], bounds.start, bounds.end_exclusive));
    const changed = changedFields.length > 0;
    const planned = plannedFields.length > 0;
    const lifecycleTimeline = TIMELINE_FIELDS.flatMap((source_field) => {
      const timestamp = order[source_field];
      return timestamp ? [{ source_field, timestamp }] : [];
    }).sort((a, b) => sortableTimestamp(a.timestamp).localeCompare(sortableTimestamp(b.timestamp))
      || a.source_field.localeCompare(b.source_field));
    const evidenceRef = `${connection_id}:${order.id}`;
    return {
      connection_id,
      connection_name,
      id: order.id,
      evidence_ref: evidenceRef,
      id_cliente: order.id_cliente,
      cliente_ref: order.id_cliente ? clientRef.get(`${connection_id}\u0000${order.id_cliente}`) ?? null : null,
      entity_type: classifyEntityType(order),
      id_contrato_kit: order.id_contrato_kit,
      id_login: order.id_login,
      id_tecnico: order.id_tecnico,
      id_atendente: order.id_atendente,
      setor: order.setor,
      contract_kit_ref: order.id_contrato_kit ? contractKitRefs.get(`${connection_id}\u0000${order.id_contrato_kit}`) ?? null : null,
      access_login_ref: order.id_login ? loginRefs.get(`${connection_id}\u0000${order.id_login}`) ?? null : null,
      id_estrutura: order.id_estrutura,
      // `connection_id` é a conexão da integração IXC, não um enlace físico.
      physical_connection_id: null,
      source_order_type: order.tipo,
      source_open_origin: order.origem_os_aberta,
      id_assunto: order.id_assunto,
      assunto: subject_name,
      categoria: category,
      data_abertura: order.data_abertura,
      data_hora_encaminhado: order.data_hora_encaminhado,
      data_hora_assumido: order.data_hora_assumido,
      data_hora_analise: order.data_hora_analise,
      data_fechamento: order.data_fechamento,
      data_inicio: order.data_inicio,
      data_hora_execucao: order.data_hora_execucao,
      data_final: order.data_final,
      data_agenda: order.data_agenda,
      data_agenda_final: order.data_agenda_final,
      data_reservada: order.data_reservada,
      data_reagendar: order.data_reagendar,
      data_prev_final: order.data_prev_final,
      ultima_atualizacao: order.ultima_atualizacao,
      data_prazo_limite: order.data_prazo_limite,
      status_atual: order.status,
      status_classification: classifyCurrentStatus(order.status),
      status_as_of: generatedAt,
      status_at_period_end: null,
      status_at_period_end_availability: { available: false as const, reason: 'A origem consultada fornece o estado atual, sem histórico de status para reconstruir o fechamento do período.' },
      status_events: null,
      status_events_availability: { available: false as const, reason: 'A coleção su_oss_chamado confirma marcos de data e situação atual, mas não identifica uma fonte com cada alteração de status, status anterior/novo e operador. Os marcos da linha são exportados separadamente em lifecycle_timeline.' },
      collected_by: order.collected_by,
      activity_in_month: { opened, closed, changed, planned, changed_fields: changedFields, planned_fields: plannedFields },
      lifecycle_timeline: lifecycleTimeline,
      analysis_included: opened || closed || changed || planned,
      diagnosis: {
        cause_code: null,
        confirmed: false as const,
        source_diagnosis_id: order.id_su_diagnostico,
        source_detailed_diagnosis_id: order.id_diagnostico_especifico,
        availability: 'diagnosis_catalog_not_collected' as const,
      },
      reported_symptom: sanitizeIxcText(order.mensagem) || null,
      technical_conclusion: order.solucao ? sanitizeIxcText(order.solucao) || null : null,
      actions: { items: order.solucao ? [{ source_field: 'solucao', text: sanitizeIxcText(order.solucao) }] : [], availability: order.solucao ? 'solution_field_only' as const : 'interaction_history_not_collected' as const },
      resolution: {
        // Status operacional finalizado não prova resolução técnica nem aceite do cliente.
        technical_status: 'unknown' as const,
        customer_confirmation: null,
        availability: 'customer_confirmation_not_collected' as const,
      },
      id_tecnico_ref: order.id_tecnico ? collaboratorRefs.get(order.id_tecnico) ?? null : null,
      id_atendente_ref: order.id_atendente ? collaboratorRefs.get(order.id_atendente) ?? null : null,
      setor_ref: order.setor ? teamRefs.get(order.setor) ?? null : null,
      solucao: order.solucao ? sanitizeIxcText(order.solucao) || null : null,
      justificativa_sla_atrasado: order.justificativa_sla_atrasado ? sanitizeIxcText(order.justificativa_sla_atrasado) || null : null,
      status_pesquisa_satisfacao: order.status_pesquisa_satisfacao,
      status_conexao: order.status_conexao,
      status_assinatura: order.status_assinatura,
      status_sla: order.status_sla,
      infrastructure: {
        pop_id: null,
        tower_id: null,
        ap_id: null,
        link_id: null,
        port_id: null,
        equipment_ids: [],
        incident_id: null,
        availability: 'infrastructure_and_incident_links_not_collected' as const,
      },
      relationship: { parent_order_id: null, related_order_ids: [], duplicate_of: null, availability: 'relationships_not_collected' as const },
      cancellation: null,
      id_ticket: order.id_ticket,
      mensagem: sanitizeIxcText(order.mensagem),
      mensagem_resposta: sanitizeIxcText(order.mensagem_resposta),
      mensagem_sanitizada: sanitizeIxcText(order.mensagem),
      resposta_sanitizada: sanitizeIxcText(order.mensagem_resposta),
    };
  }).sort((a, b) => a.connection_id.localeCompare(b.connection_id)
    || String(a.id_cliente ?? '').localeCompare(String(b.id_cliente ?? ''))
    || (isoDate(a.data_abertura) ?? '').localeCompare(isoDate(b.data_abertura) ?? '')
    || a.id.localeCompare(b.id));

  const monthlyOrders = orders.filter((order) => order.activity_in_month.opened || order.activity_in_month.closed || order.activity_in_month.changed || order.activity_in_month.planned);
  const customers = new Map<string, { connection_id: string; id_cliente: string; cliente_ref: string; order_ids: string[] }>();
  const byDate = new Map<string, string[]>();
  for (const order of orders) {
    if (order.id_cliente && order.cliente_ref) {
      const key = `${order.connection_id}\u0000${order.id_cliente}`;
      const group = customers.get(key) ?? { connection_id: order.connection_id, id_cliente: order.id_cliente, cliente_ref: order.cliente_ref, order_ids: [] };
      group.order_ids.push(order.evidence_ref);
      customers.set(key, group);
    }
    const date = orderDate(order) ?? 'data-ausente';
    const ids = byDate.get(date) ?? [];
    ids.push(order.evidence_ref);
    byDate.set(date, ids);
  }

  const cancellationCandidates = monthlyOrders.filter((order) => order.categoria === 'CANCELAMENTO' && order.id_cliente && order.cliente_ref).map((cancel) => {
    const customerId = cancel.id_cliente!;
    const customerRef = cancel.cliente_ref!;
    // Só uma data real de fechamento ancora a janela de atendimentos anteriores.
    // Abertura/última atualização não são data de cancelamento efetivado.
    const cancelledAt = isoDate(cancel.data_fechamento);
    const cutoff = cancelledAt ? new Date(new Date(`${cancelledAt}T00:00:00Z`).getTime() - lookbackDays * 86_400_000).toISOString().slice(0, 10) : null;
    const preceding = orders.filter((candidate) => {
      if (candidate.connection_id !== cancel.connection_id || candidate.id_cliente !== customerId || candidate.id === cancel.id) return false;
      const date = isoDate(candidate.data_fechamento);
      return !!date && !!cancelledAt && !!cutoff && date >= cutoff && date < cancelledAt;
    });
    return {
      connection_id: cancel.connection_id,
      id_cliente: customerId,
      cliente_ref: customerRef,
      cancellation_order_id: cancel.evidence_ref,
      cancellation_subject_id: cancel.id_assunto,
      cancellation_date: cancelledAt,
      preceding_order_ids: preceding.map((order) => order.evidence_ref),
    };
  });

  const customerContracts = scanTotals.contract_snapshots.flatMap(({ connection_id, contract }) => {
    const connectionRefValue = connectionRef.get(connection_id);
    const customerRefValue = contract.id_cliente ? clientRef.get(`${connection_id}\u0000${contract.id_cliente}`) : null;
    const contractRefValue = contractRefs.get(`${connection_id}\u0000${contract.id}`);
    if (!connectionRefValue || !customerRefValue || !contractRefValue) return [];
    return [{
      connection_id,
      id_cliente: contract.id_cliente,
      id_contrato: contract.id,
      connection_ref: connectionRefValue,
      cliente_ref: customerRefValue,
      contract_ref: contractRefValue,
      plan_name: contract.plan_name ? sanitizeIxcText(contract.plan_name) : null,
      contract_status: contract.contract_status,
      internet_status: contract.internet_status,
      activation_date: contract.activation_date,
      status_as_of: generatedAt,
    }];
  });

  const recurrenceCandidates: SupportAnalysisEvidence['recurrence_candidates'] = [];
  for (const resolved of monthlyOrders) {
    const resolvedAt = isoDate(resolved.data_fechamento);
    if (resolved.entity_type !== 'subscriber' || !resolved.id_cliente || !resolvedAt || resolved.status_atual.toUpperCase() !== 'F') continue;
    for (const returned of orders) {
      if (returned.connection_id !== resolved.connection_id || returned.id_cliente !== resolved.id_cliente || returned.id === resolved.id) continue;
      if (!sameService(resolved, returned)) continue;
      const returnedAt = isoDate(returned.data_abertura);
      if (!returnedAt || returnedAt <= resolvedAt || returnedAt > bounds.lookahead_end || returned.entity_type !== 'subscriber') continue;
      const days = Math.floor((Date.parse(`${returnedAt}T00:00:00Z`) - Date.parse(`${resolvedAt}T00:00:00Z`)) / 86_400_000);
      const window = ([7, 15, 30] as const).find((value) => days <= value);
      if (!window || !resolved.cliente_ref) continue;
      recurrenceCandidates.push({
        connection_id: resolved.connection_id,
        order_ref: resolved.evidence_ref,
        related_order_ref: returned.evidence_ref,
        customer_ref: resolved.cliente_ref,
        window_days: window,
        rule: 'same_contract_or_access_after_recorded_close',
        confirmed: false,
        symptom_match: 'not_assessed',
      });
    }
  }

  // O JSON inclui contexto e acompanhamento. Apenas as O.S. com atividade no
  // mês são enviadas à IA; a relação de casos vizinhos fica rastreável no JSON.
  const analyzedRefs = new Set(monthlyOrders.map((order) => order.evidence_ref));
  for (const candidate of cancellationCandidates) {
    for (const ref of candidate.preceding_order_ids) analyzedRefs.add(ref);
  }
  for (const candidate of recurrenceCandidates) {
    analyzedRefs.add(candidate.order_ref);
    analyzedRefs.add(candidate.related_order_ref);
  }
  for (const order of orders) order.analysis_included = analyzedRefs.has(order.evidence_ref);

  const countsByEntityType = { subscriber: 0, infrastructure: 0, test: 0, unknown: 0 };
  for (const order of orders) if (order.activity_in_month.opened || order.activity_in_month.closed || order.activity_in_month.changed || order.activity_in_month.planned) countsByEntityType[order.entity_type] += 1;
  const lookbackCount = orders.filter((order) => {
    const dates = TIMELINE_FIELDS.map((field) => isoDate(order[field])).filter((date): date is string => !!date);
    return !monthlyOrders.includes(order) && dates.some((date) => date >= bounds.lookback_start && date < bounds.start);
  }).length;
  const followupCount = orders.filter((order) => {
    const dates = TIMELINE_FIELDS.map((field) => isoDate(order[field])).filter((date): date is string => !!date);
    return !monthlyOrders.includes(order) && dates.some((date) => date >= bounds.end_exclusive && date <= bounds.lookahead_end);
  }).length;

  const evidence: SupportAnalysisEvidence = {
    schema_version: '2.3',
    generated_at: new Date().toISOString(),
    timezone: 'America/Sao_Paulo',
    filters: {
      source_tables: ['su_oss_assunto', 'su_oss_chamado', 'cliente_contrato'],
      subject_filter: 'su_oss_chamado.id_assunto = subject.id',
      customer_history_filter: 'su_oss_chamado.id_cliente = customer.id AND data_abertura in [primary.data_abertura - 60 days, primary.data_abertura)',
      customer_history_subject_filter: 'none; all subject IDs are included in customer_history only',
      customer_history_service_validation: 'Compare id_contrato_kit and id_login; any conflicting populated identifier marks a different service; missing identifiers remain unknown.',
      time_fields: TIMELINE_FIELDS,
      changed_fields: CHANGED_FIELDS,
      planned_fields: PLANNED_FIELDS,
      date_operator: 'BE (P/P2 inclusive in IXC)',
      period_start: bounds.start,
      period_end: bounds.end,
      lookback_start: bounds.lookback_start,
      query_end_exclusive: bounds.query_end_exclusive,
      non_finalized_filter: 'su_oss_chamado.status NI F',
      deduplication_key: 'IXC connection id + su_oss_chamado.id',
      financial_fields: 'not queried',
    },
    period: { year, month, start: bounds.start, end: bounds.end, end_exclusive: bounds.end_exclusive, lookback_start: bounds.lookback_start, lookback_days: lookbackDays, lookahead_end: bounds.lookahead_end, lookahead_days: bounds.lookahead_days },
    coverage: {
      // Eventos, finance and network-incident relations aren't available in the confirmed source contract.
      complete: false,
      connection_count: sources.length,
      subject_count: sources.reduce((sum, source) => sum + source.subjects.length, 0),
      order_count: orders.length,
      client_count: customers.size,
      monthly_order_count: monthlyOrders.length,
      contract_rows_queried: scanTotals.contract_rows_queried,
      contract_rows_exported: customerContracts.length,
      contract_source_errors: scanTotals.contract_source_errors,
      lookback_order_count: lookbackCount,
      followup_order_count: followupCount,
      queried_rows: scanTotals.queried_rows,
      exported_orders: orders.length,
      deduplicated_rows: scanTotals.deduplicated_rows,
      excluded_rows: 0,
      errors: scanTotals.contract_source_errors,
      opened_in_month_count: monthlyOrders.filter((order) => order.activity_in_month.opened).length,
      closed_in_month_count: monthlyOrders.filter((order) => order.activity_in_month.closed).length,
      changed_in_month_count: monthlyOrders.filter((order) => order.activity_in_month.changed).length,
      planned_in_month_count: monthlyOrders.filter((order) => order.activity_in_month.planned).length,
      non_finalized_snapshot_count: orders.filter((order) => order.collected_by.includes('status_non_final')).length,
      open_at_extraction_count: orders.filter((order) => order.status_classification === 'open' && order.collected_by.includes('status_non_final')).length,
      confirmed_reopened_count: null,
      confirmed_recurrence_count: null,
      counts_by_entity_type: countsByEntityType,
      customer_history_order_count: 0,
      customer_history_query_rows: 0,
      customer_history_deduplicated_rows: 0,
      customer_history_source_errors: 0,
    },
    availability: {
      os_fields: { available: true, source: 'su_oss_chamado' },
      status_events: { available: false, source: null, reason: 'A coleção su_oss_chamado confirma marcos de data e situação atual, mas não identifica uma fonte com cada alteração de status, status anterior/novo e operador. Os marcos da linha são exportados separadamente em lifecycle_timeline.' },
      diagnosis_catalog: { available: false, source: null, reason: 'A O.S. pode fornecer IDs de diagnóstico, mas a tabela/catálogo e sua descrição ainda não foram consultados.' },
      incident_links: { available: false, source: null, reason: 'A coleção de O.S. não fornece vínculo de incidente de rede.' },
      financial_data: { available: false, source: null, reason: 'Dados financeiros não solicitados ou indisponíveis nesta coleta.' },
      customer_contract_data: {
        available: customers.size > 0 && scanTotals.contract_source_errors === 0,
        source: customers.size > 0 ? 'cliente_contrato' : null,
        reason: customers.size === 0
          ? 'Não há O.S. com id_cliente válido para consultar contratos.'
          : scanTotals.contract_source_errors > 0
            ? 'A consulta de cliente_contrato falhou em uma ou mais conexões; os contratos encontrados são snapshots incompletos.'
            : 'Snapshot atual de plano/status do cliente; não contém histórico contratual nem comprova data ou motivo de cancelamento.',
      },
      physical_connection_id: { available: false, source_field: null, reason: 'id_login representa acesso/login e id_estrutura representa estrutura; nenhum campo foi validado como enlace físico.' },
      customer_history: { available: false, source: null, complete: false, reason: 'O histórico complementar de todos os assuntos ainda não foi consultado.' },
    },
    connections: sources.map(({ connection, subjects }) => ({
      id: connection.id,
      name: connection.name,
      provider_key: connection.provider_key,
      subjects: subjects.map(({ id, name, category, source_type }) => ({ id, name, category, source_type })),
    })),
    customers: [...customers.values()],
    customer_history: {
      lookback_days: 60,
      available: false,
      complete: false,
      queried_rows: 0,
      deduplicated_rows: 0,
      source_errors: 0,
      records: [],
    },
    customer_contracts: customerContracts,
    financial_records: [],
    customer_financial_summaries: [],
    by_date: [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, order_ids]) => ({ date, order_ids })),
    orders: orders.map(({ mensagem: _message, mensagem_resposta: _reply, ...metadata }) => metadata),
    cancellation_candidates: cancellationCandidates,
    recurrence_candidates: recurrenceCandidates,
  };
  return { evidence, workOrders: orders, monthlyOrders, analysisOrders: orders.filter((order) => order.analysis_included) };
}

function inMonth(value: string | null, start: string, endExclusive: string): boolean {
  const date = isoDate(value);
  return !!date && date >= start && date < endExclusive;
}

function orderDate(order: Pick<SupportAnalysisOrder, 'data_abertura' | 'data_fechamento' | 'ultima_atualizacao'>): string | null {
  return isoDate(order.data_fechamento) ?? isoDate(order.ultima_atualizacao) ?? isoDate(order.data_abertura);
}

export function classifyEntityType(order: Pick<SafeIxcOrder, 'tipo' | 'subject_type' | 'origem_os_aberta' | 'id_estrutura' | 'id_cliente'>): SupportAnalysisOrder['entity_type'] {
  const values = [order.tipo, order.subject_type, order.origem_os_aberta]
    .filter((value): value is string => !!value)
    .map((value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase());
  if (values.some((value) => ['estrutura', 'infraestrutura', 'estrutura_propria', 'propria'].includes(value))) return 'infrastructure';
  if (values.some((value) => ['teste', 'test', 'homologacao'].includes(value))) return 'test';
  if (values.some((value) => ['c', 'cliente', 'assinante', 'subscriber'].includes(value))) return 'subscriber';
  if (order.id_estrutura && !order.id_cliente) return 'infrastructure';
  return 'unknown';
}

function classifyCurrentStatus(status: string): SupportAnalysisOrder['status_classification'] {
  const normalized = status.trim().toUpperCase();
  if (!normalized) return 'unknown';
  if (normalized === 'F') return 'finalized';
  if (normalized === 'A' || normalized === 'AN') return 'open';
  return 'other';
}

function sameService(left: SupportAnalysisOrder, right: SupportAnalysisOrder): boolean {
  const comparisons = [
    [left.id_contrato_kit, right.id_contrato_kit],
    [left.id_login, right.id_login],
  ].filter(([a, b]) => !!a && !!b);
  return comparisons.length > 0 && comparisons.every(([a, b]) => a === b);
}

function sortableTimestamp(value: string): string {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?/);
  if (iso) return `${iso[1]}${iso[2]}${iso[3]}${iso[4] ?? '00'}${iso[5] ?? '00'}${iso[6] ?? '00'}`;
  const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?/);
  if (br) return `${br[3]}${br[2]}${br[1]}${br[4] ?? '00'}${br[5] ?? '00'}${br[6] ?? '00'}`;
  return value;
}

export function buildSubjectTotals(
  connections: SupportAnalysisEvidence['connections'],
  orders: SupportAnalysisOrder[],
): SupportAnalysisSubjectTotal[] {
  const totals = new Map<string, SupportAnalysisSubjectTotal>();
  for (const connection of connections) {
    for (const subject of connection.subjects) {
      const key = `${connection.id}\u0000${subject.id}`;
      totals.set(key, {
        connection_id: connection.id,
        connection_name: connection.name,
        id_assunto: subject.id,
        assunto: subject.name,
        categoria: subject.category,
        quantidade: 0,
      });
    }
  }
  for (const order of orders) {
    const total = totals.get(`${order.connection_id}\u0000${order.id_assunto}`);
    if (total) total.quantidade += 1;
  }
  return [...totals.values()].sort((a, b) => b.quantidade - a.quantidade || a.assunto.localeCompare(b.assunto));
}

export function sanitizeIxcText(value: string): string {
  return value
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[e-mail removido]')
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[documento removido]')
    .replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, '[documento removido]')
    .replace(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?9?\d{4}[-.\s]?\d{4}/g, '[telefone removido]')
    .replace(/\b\d+:[A-Za-z0-9+/=._-]{8,}\b/g, '[credencial removida]')
    .replace(/\b(senha|password|token|chave)\s*[:=]\s*[^\s,;]+/gi, '$1: [removido]')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitWorkOrders(orders: AnalysisWorkOrder[], maxChars = 22_000): AnalysisWorkOrder[][] {
  const pieces: AnalysisWorkOrder[] = [];
  for (const order of orders) {
    const messageParts = splitText(order.mensagem, 7_000);
    const replyParts = splitText(order.mensagem_resposta, 7_000);
    const count = Math.max(messageParts.length, replyParts.length);
    for (let index = 0; index < count; index += 1) {
      pieces.push({
        ...order,
        mensagem: messageParts[index] ?? '',
        mensagem_resposta: replyParts[index] ?? '',
        _part: `${index + 1}/${count}`,
      } as AnalysisWorkOrder);
    }
  }
  const batches: AnalysisWorkOrder[][] = [];
  let current: AnalysisWorkOrder[] = [];
  let size = 0;
  for (const piece of pieces) {
    const pieceSize = JSON.stringify(piece).length;
    if (current.length && size + pieceSize > maxChars) {
      batches.push(current);
      current = [];
      size = 0;
    }
    current.push(piece);
    size += pieceSize;
  }
  if (current.length) batches.push(current);
  return batches;
}

function splitText(text: string, size: number): string[] {
  const cleaned = sanitizeIxcText(text);
  if (!cleaned) return [''];
  const parts: string[] = [];
  for (let offset = 0; offset < cleaned.length; offset += size) parts.push(cleaned.slice(offset, offset + size));
  return parts;
}
