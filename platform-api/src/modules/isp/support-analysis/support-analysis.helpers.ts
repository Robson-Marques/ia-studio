import { SupportAnalysisEvidence, SupportAnalysisOrder, SafeIxcOrder, SupportLifecycleField } from './support-analysis.types';
import { sanitizeIxcSourceFields, sanitizeIxcText } from './support-analysis.sanitizer';
import type { IxcConnectionSubjects } from './support-analysis.reader';
import { DEFAULT_LOOKBACK_DAYS } from './support-analysis.constants';

export type AnalysisWorkOrder = SupportAnalysisOrder;

const CHANGED_FIELDS: SupportLifecycleField[] = [
  'ultima_atualizacao', 'data_hora_encaminhado', 'data_hora_assumido', 'data_hora_analise',
  'data_inicio', 'data_hora_execucao', 'data_final', 'data_reagendar',
];
const PLANNED_FIELDS: SupportLifecycleField[] = [
  'data_agenda', 'data_agenda_final', 'data_reservada', 'data_prev_final', 'data_prazo_limite',
];
const IXC_ORDER_FIELDS = [
  'id', 'apartamento', 'bairro', 'bloco', 'complemento', 'data_abertura', 'data_agenda', 'data_agenda_final',
  'data_fechamento', 'data_final', 'data_hora_analise', 'data_hora_assumido', 'data_hora_encaminhado',
  'data_hora_execucao', 'data_inicio', 'data_prazo_limite', 'data_prev_final', 'data_reagendar', 'data_reservada',
  'dica_assinatura_digital', 'endereco', 'gera_comissao', 'habilita_assinatura_cliente', 'id_assunto', 'id_atendente',
  'id_cidade', 'id_cliente', 'id_condominio', 'id_contrato_kit', 'id_estrutura', 'id_filial', 'id_login', 'id_receber',
  'id_su_diagnostico', 'id_tecnico', 'id_ticket', 'id_wfl_param_os', 'id_wfl_tarefa', 'ids_login_regiao_manutencao',
  'idx', 'impresso', 'justificativa_sla_atrasado', 'latitude', 'liberado', 'longitude', 'melhor_horario_agenda',
  'mensagem', 'mensagem_resposta', 'origem_cadastro', 'origem_change_endereco', 'origem_endereco',
  'origem_endereco_estrutura', 'origem_os_aberta', 'preview', 'prioridade', 'protocolo', 'referencia',
  'regiao_manutencao', 'setor', 'solucao', 'status', 'status_assinatura', 'status_conexao',
  'status_pesquisa_satisfacao', 'status_sla', 'tipo', 'ultima_atualizacao', 'valor_outras_despesas',
  'valor_total', 'valor_total_comissao', 'valor_unit_comissao', 'id_diagnostico_especifico',
];

export function isoDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}

export function monthBounds(year: number, month: number, lookbackDays = DEFAULT_LOOKBACK_DAYS) {
  const startDate = new Date(Date.UTC(year, month - 1, 1));
  const nextMonthDate = new Date(Date.UTC(year, month, 1));
  const endDate = new Date(nextMonthDate.getTime() - 86_400_000);
  const lookbackStartDate = new Date(startDate.getTime() - lookbackDays * 86_400_000);
  const todayInSaoPaulo = dateInSaoPaulo(new Date());
  const todayExclusive = new Date(Date.parse(`${todayInSaoPaulo}T00:00:00Z`) + 86_400_000);
  const queryEndExclusiveDate = new Date(Math.min(nextMonthDate.getTime(), todayExclusive.getTime()));
  const coveredEndDate = new Date(queryEndExclusiveDate.getTime() - 86_400_000);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return {
    start: iso(startDate),
    end: iso(endDate),
    end_exclusive: iso(nextMonthDate),
    covered_start: iso(startDate),
    covered_end: iso(coveredEndDate),
    query_end_exclusive: iso(queryEndExclusiveDate),
    period_complete: queryEndExclusiveDate.getTime() >= nextMonthDate.getTime(),
    lookback_start: iso(lookbackStartDate),
    lookback_days: lookbackDays,
  };
}

function dateInSaoPaulo(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values['year']}-${values['month']}-${values['day']}`;
}

export function monthHasStarted(year: number, month: number, now = new Date()): boolean {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  return dateInSaoPaulo(now) >= start;
}

export function buildEvidence(
  year: number,
  month: number,
  lookbackDays: number,
  sources: IxcConnectionSubjects[],
  rawOrders: Array<{ connection_id: string; connection_name: string; subject_name: string; order: SafeIxcOrder }>,
  scanTotals: { queried_rows: number; deduplicated_rows: number; discarded_nonfinal_status_rows: number },
) {
  const bounds = monthBounds(year, month, lookbackDays);
  const generatedAt = new Date().toISOString();
  const orders: AnalysisWorkOrder[] = rawOrders.map(({ connection_id, connection_name, subject_name, order }) => {
    const opened = inMonth(order.data_abertura, bounds.start, bounds.query_end_exclusive);
    const closed = inMonth(order.data_fechamento, bounds.start, bounds.query_end_exclusive);
    const changedFields = CHANGED_FIELDS.filter((field) => inMonth(order[field], bounds.start, bounds.query_end_exclusive));
    const plannedFields = PLANNED_FIELDS.filter((field) => inMonth(order[field], bounds.start, bounds.query_end_exclusive));
    const rawFields = sanitizeIxcSourceFields(order.source_fields ?? {});
    return {
      connection_id,
      connection_name,
      id: order.id,
      evidence_ref: `${connection_id}:${order.id}`,
      id_cliente: order.id_cliente,
      id_contrato_kit: order.id_contrato_kit,
      id_login: order.id_login,
      id_estrutura: order.id_estrutura,
      id_assunto: order.id_assunto,
      assunto: subject_name,
      tipo: order.tipo,
      setor: order.setor,
      id_tecnico: order.id_tecnico,
      id_atendente: order.id_atendente,
      id_ticket: order.id_ticket,
      id_su_diagnostico: order.id_su_diagnostico,
      id_diagnostico_especifico: order.id_diagnostico_especifico,
      status: order.status,
      status_conexao: order.status_conexao,
      status_assinatura: order.status_assinatura,
      status_sla: order.status_sla,
      status_pesquisa_satisfacao: order.status_pesquisa_satisfacao,
      origem_os_aberta: order.origem_os_aberta,
      mensagem: sanitizeIxcText(order.mensagem),
      mensagem_resposta: sanitizeIxcText(order.mensagem_resposta),
      solucao: order.solucao === null ? null : sanitizeIxcText(order.solucao),
      justificativa_sla_atrasado: order.justificativa_sla_atrasado === null ? null : sanitizeIxcText(order.justificativa_sla_atrasado),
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
      data_prazo_limite: order.data_prazo_limite,
      ultima_atualizacao: order.ultima_atualizacao,
      collected_by: order.collected_by,
      activity_in_month: { opened, closed, changed_fields: changedFields, planned_fields: plannedFields },
      service_duration: calculateServiceDuration(order),
      source_fields: rawFields,
      field_availability: buildFieldAvailability(rawFields),
    };
  }).sort((a, b) => a.connection_id.localeCompare(b.connection_id)
    || String(a.id_cliente ?? '').localeCompare(String(b.id_cliente ?? ''))
    || (isoDate(a.data_abertura) ?? '').localeCompare(isoDate(b.data_abertura) ?? '')
    || a.id.localeCompare(b.id));

  const monthlyOrders = orders;
  const customers = new Map<string, { connection_id: string; id_cliente: string; order_ids: string[] }>();
  const statusCounts: Record<string, number> = {};
  for (const order of orders) {
    if (order.id_cliente) {
      const key = `${order.connection_id}\u0000${order.id_cliente}`;
      const group = customers.get(key) ?? { connection_id: order.connection_id, id_cliente: order.id_cliente, order_ids: [] };
      group.order_ids.push(order.evidence_ref);
      customers.set(key, group);
    }
    const status = order.status.trim() || '(vazio)';
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
  }

  const evidence: SupportAnalysisEvidence = {
    schema_version: '5.0',
    generated_at: generatedAt,
    timezone: 'America/Sao_Paulo',
    filters: {
      source_tables: ['su_oss_assunto', 'su_oss_chamado'],
      subject_filter: 'su_oss_chamado.id_assunto = subject.id; all subjects or the selected subject',
      main_period_filter: 'su_oss_chamado.data_fechamento in [period_start, period_end_exclusive); somente status F; datas de abertura, atualização, agendamento e execução não substituem o fechamento',
      customer_history_filter: `su_oss_chamado.id_cliente = primary.id_cliente AND data_abertura in [primary.data_abertura - ${DEFAULT_LOOKBACK_DAYS} days, primary.data_fechamento]`,
      customer_history_subject_filter: 'none; every subject is included in the linked customer history',
      deduplication_key: 'IXC connection id + su_oss_chamado.id',
      period_start: bounds.start,
      period_end: bounds.end,
      covered_period_end: bounds.covered_end,
      query_end_exclusive: bounds.query_end_exclusive,
      selected_month_fully_covered: bounds.period_complete,
      lookback_start: bounds.lookback_start,
      history_days_before_each_primary: DEFAULT_LOOKBACK_DAYS,
      history_through_extraction: false,
      main_order_date_field: 'data_fechamento',
    },
    period: {
      year, month, start: bounds.start, end: bounds.end, end_exclusive: bounds.end_exclusive,
      covered_start: bounds.covered_start, covered_end: bounds.covered_end,
      query_end_exclusive: bounds.query_end_exclusive, period_complete: bounds.period_complete,
      lookback_start: bounds.lookback_start, lookback_days: DEFAULT_LOOKBACK_DAYS,
    },
    coverage: {
      complete: bounds.period_complete,
      connection_count: sources.length,
      subject_count: sources.reduce((sum, source) => sum + source.subjects.length, 0),
      order_count: orders.length,
      client_count: customers.size,
      monthly_order_count: monthlyOrders.length,
      queried_rows: scanTotals.queried_rows,
      exported_orders: orders.length,
      deduplicated_rows: scanTotals.deduplicated_rows,
      discarded_rows: scanTotals.discarded_nonfinal_status_rows,
      discarded_nonfinal_status_rows: scanTotals.discarded_nonfinal_status_rows,
      errors: 0,
      subject_catalog_errors: 0,
      opened_in_month_count: monthlyOrders.filter((order) => order.activity_in_month.opened).length,
      closed_in_month_count: monthlyOrders.filter((order) => order.activity_in_month.closed).length,
      other_date_marker_in_month_count: monthlyOrders.filter((order) => order.activity_in_month.changed_fields.length > 0 || order.activity_in_month.planned_fields.length > 0).length,
      open_in_month_count: 0,
      open_at_extraction_count: 0,
      status_movement_count: null,
      current_status_counts: statusCounts,
      customer_history_order_count: 0,
      customer_history_link_count: 0,
      customer_history_followup_order_count: 0,
      customer_history_query_rows: 0,
      customer_history_deduplicated_rows: 0,
      customer_history_source_errors: 0,
      customer_history_during_execution_order_count: 0,
      structure_order_count: 0,
      structure_query_rows: 0,
      structure_deduplicated_rows: 0,
      structure_source_errors: 0,
      related_cancellation_order_count: 0,
      related_cancellation_query_rows: 0,
      related_cancellation_source_errors: 0,
      duration_metrics: buildDurationMetrics(monthlyOrders),
    },
    availability: {
      os_fields: { available: true, source: 'su_oss_chamado' },
      status_events: { available: false, source: null, reason: 'A coleção consultada não identifica uma fonte de transições com situação anterior/nova e operador.' },
      diagnosis_catalog: { available: false, source: null, reason: 'A coleção fornecida não documenta a consulta do catálogo de diagnósticos; os IDs presentes na O.S. são preservados.' },
      customer_history: { available: false, source: null, complete: false, reason: 'O histórico complementar ainda não foi consultado.' },
    },
    connections: sources.map(({ connection, subjects }) => ({
      id: connection.id,
      name: connection.name,
      provider_key: connection.provider_key,
      subjects: subjects.map(({ id, name, source_type }) => ({ id, name, source_type })),
    })),
    customers: [...customers.values()],
    customer_history: { lookback_days: DEFAULT_LOOKBACK_DAYS, followup_through_extraction: false, available: false, complete: false, queried_rows: 0, deduplicated_rows: 0, source_errors: 0, records: [] },
    orders,
    all_subject_catalogs: sources.map(({ connection, subjects }) => ({
      connection_id: connection.id,
      collection_status: 'complete' as const,
      limitation: null,
      subjects: subjects.map(({ id, name, source_type, source_fields }) => ({ id, name, source_type, source_fields: sanitizeIxcSourceFields(source_fields ?? {}) })),
    })),
    structure_orders: [],
    structure_collection: { available: true, queried_rows: 0, deduplicated_rows: 0, source_errors: 0, limitation: null },
    cancelamentos_e_retiradas_relacionados: {
      available: true, query_status: 'not_triggered', queried_rows: 0, unique_records: 0, deduplicated_rows: 0,
      source_errors: 0, records: [], limitation: null,
    },
  };
  return { evidence, workOrders: orders, monthlyOrders };
}

export function hasPeriodActivity(order: Pick<SupportAnalysisOrder, 'activity_in_month'>): boolean {
  return order.activity_in_month.opened || order.activity_in_month.closed
    || order.activity_in_month.changed_fields.length > 0 || order.activity_in_month.planned_fields.length > 0;
}

function inMonth(value: string | null, start: string, endExclusive: string): boolean {
  const date = isoDate(value);
  return !!date && date >= start && date < endExclusive;
}

function calculateServiceDuration(order: SafeIxcOrder): SupportAnalysisOrder['service_duration'] {
  const startRaw = order.data_abertura;
  const endField: SupportAnalysisOrder['service_duration']['end_field'] = order.data_fechamento
    ? 'data_fechamento' : order.status.toUpperCase() === 'F' && order.data_final ? 'data_final' : null;
  const endRaw = endField === 'data_fechamento' ? order.data_fechamento : endField === 'data_final' ? order.data_final : null;
  const empty = (issue: NonNullable<SupportAnalysisOrder['service_duration']['issue']>): SupportAnalysisOrder['service_duration'] => ({
    start_raw: startRaw, end_raw: endRaw, start_field: 'data_abertura' as const, end_field: endField,
    valid: false, precision: null, duration_minutes: null, days: null, hours: null, minutes: null, exceptional: false, issue,
  });
  if (!startRaw) return empty('missing_start');
  if (!endRaw) return empty('missing_end');
  const start = parseIxcDateTime(startRaw);
  const end = parseIxcDateTime(endRaw);
  if (!start || !end) return empty('invalid_date');
  if (end.epoch < start.epoch) return empty('end_before_start');
  const duration = Math.round((end.epoch - start.epoch) / 60_000);
  return {
    start_raw: startRaw, end_raw: endRaw, start_field: 'data_abertura', end_field: endField,
    valid: true, precision: start.precision === 'second' && end.precision === 'second' ? 'second' : 'day',
    duration_minutes: duration, days: Math.floor(duration / 1440), hours: Math.floor((duration % 1440) / 60), minutes: duration % 60,
    exceptional: duration > 30 * 1440, issue: null,
  };
}

function parseIxcDateTime(value: string): { epoch: number; precision: 'second' | 'day' } | null {
  const iso = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?$/);
  const br = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}):(\d{2}))?$/);
  const parts = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3]), Number(iso[4] ?? 0), Number(iso[5] ?? 0), Number(iso[6] ?? 0)]
    : br ? [Number(br[3]), Number(br[2]), Number(br[1]), Number(br[4] ?? 0), Number(br[5] ?? 0), Number(br[6] ?? 0)] : null;
  if (!parts) return null;
  const [year, month, day, hour, minute, second] = parts;
  const epoch = Date.UTC(year, month - 1, day, hour, minute, second);
  const date = new Date(epoch);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day
    || hour > 23 || minute > 59 || second > 59) return null;
  return { epoch, precision: iso?.[4] || br?.[4] ? 'second' : 'day' };
}

function buildDurationMetrics(orders: AnalysisWorkOrder[]): SupportAnalysisEvidence['coverage']['duration_metrics'] {
  const durations = orders.map((order) => order.service_duration);
  const valid = durations.filter((duration) => duration.valid && duration.duration_minutes !== null);
  const exact = valid.filter((duration) => duration.precision === 'second');
  const averagePool = exact.filter((duration) => !duration.exceptional);
  const sum = averagePool.reduce((total, duration) => total + (duration.duration_minutes ?? 0), 0);
  return {
    valid_order_count: valid.length,
    full_timestamp_order_count: exact.length,
    exceptional_order_count: valid.filter((duration) => duration.exceptional).length,
    invalid_date_order_count: durations.filter((duration) => ['invalid_date', 'end_before_start'].includes(duration.issue || '')).length,
    missing_date_order_count: durations.filter((duration) => ['missing_start', 'missing_end'].includes(duration.issue || '')).length,
    mean_duration_minutes: averagePool.length ? Math.round(sum / averagePool.length) : null,
    exceptional_threshold_days: 30,
  };
}

export function buildFieldAvailability(fields: Record<string, unknown>): Record<string, 'present' | 'empty' | 'not_returned'> {
  const names = new Set([...IXC_ORDER_FIELDS, ...Object.keys(fields)]);
  return Object.fromEntries([...names].sort().map((name) => {
    if (!Object.prototype.hasOwnProperty.call(fields, name)) return [name, 'not_returned'];
    const value = fields[name];
    return [name, value === null || value === undefined || value === '' ? 'empty' : 'present'];
  }));
}
