import { IxcFinancialRecord } from './support-analysis.reader';
import { SupportAnalysisEvidence } from './support-analysis.types';

export function addFinancialEvidence(
  evidence: SupportAnalysisEvidence,
  rawRecords: Array<{ connection_id: string; record: IxcFinancialRecord }>,
  sourceError: string | null,
): SupportAnalysisEvidence {
  if (sourceError) {
    evidence.availability.financial_data = { available: false, source: null, reason: sourceError };
    evidence.financial_records = [];
    evidence.customer_financial_summaries = [];
    return evidence;
  }

  const cancellationClients = new Set(evidence.cancellation_candidates.map((item) => `${item.connection_id}\u0000${item.id_cliente}`));
  const connectionRefs = new Map(evidence.connections.map((item) => [item.id, item.id]));
  const customerRefs = new Map(evidence.customers.map((item) => [`${item.connection_id}\u0000${item.id_cliente}`, item.cliente_ref]));
  const scoped = rawRecords.filter(({ connection_id, record }) => cancellationClients.has(`${connection_id}\u0000${record.id_cliente}`));
  const unique = new Map<string, { connection_id: string; record: IxcFinancialRecord }>();
  for (const item of scoped) unique.set(`${item.connection_id}\u0000${item.record.id}`, item);
  const ordered = [...unique.values()].sort((a, b) => a.connection_id.localeCompare(b.connection_id) || a.record.id_cliente.localeCompare(b.record.id_cliente) || a.record.id.localeCompare(b.record.id, 'en', { numeric: true }));
  const titleRefs = new Map(ordered.map((item) => [`${item.connection_id}\u0000${item.record.id}`, `${item.connection_id}:${item.record.id}`]));
  const generatedDay = evidence.generated_at.slice(0, 10);
  const money = (value: string | null): number | null => {
    if (!value) return null;
    let text = value.trim().replace(/[^\d,.-]/g, '');
    if (!text) return null;
    if (text.includes(',') && text.includes('.')) text = text.replaceAll('.', '').replace(',', '.');
    else if (text.includes(',')) text = text.replace(',', '.');
    const parsed = Number(text);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : null;
  };
  const date = (value: string | null): string | null => {
    if (!value) return null;
    const iso = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (iso) return iso[1];
    const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
  };
  evidence.financial_records = ordered.flatMap(({ connection_id, record }) => {
    const connection_ref = connectionRefs.get(connection_id);
    const cliente_ref = customerRefs.get(`${connection_id}\u0000${record.id_cliente}`);
    if (!connection_ref || !cliente_ref) return [];
    return [{
      connection_id, id_cliente: record.id_cliente, id_titulo: record.id,
      connection_ref, cliente_ref,
      receivable_ref: titleRefs.get(`${connection_id}\u0000${record.id}`)!,
      due_date: date(record.due_date), payment_date: date(record.payment_date),
      amount: money(record.amount), open_amount: money(record.open_amount),
      status: record.status, released: record.released,
    }];
  });

  evidence.customer_financial_summaries = evidence.cancellation_candidates.flatMap((candidate) => {
    const connection_ref = connectionRefs.get(candidate.connection_id);
    if (!connection_ref) return [];
    const records = ordered.filter(({ connection_id, record }) => connection_id === candidate.connection_id && record.id_cliente === candidate.id_cliente).map(({ record }) => record);
    const open = records.filter((record) => record.released && !['C', 'R'].includes((record.status ?? '').toUpperCase()));
    const overdue = open.filter((record) => {
      const due = date(record.due_date);
      return !!due && due < generatedDay;
    });
    const monthStart = `${evidence.period.year}-${String(evidence.period.month).padStart(2, '0')}-01`;
    const monthEnd = evidence.period.end_exclusive;
    const paid = records.filter((record) => {
      const paymentDate = date(record.payment_date);
      return (record.status ?? '').toUpperCase() === 'R' && !!paymentDate && paymentDate >= monthStart && paymentDate < monthEnd;
    });
    const sum = (items: IxcFinancialRecord[]) => {
      const values = items.map((item) => money(item.open_amount));
      return values.some((item) => item === null) ? null : Math.round((values as number[]).reduce((total, item) => total + item, 0) * 100) / 100;
    };
    const paidValues = paid.map((item) => money(item.amount));
    const dates = records.map((item) => date(item.payment_date)).filter((item): item is string => !!item).sort();
    return [{
      connection_id: candidate.connection_id,
      id_cliente: candidate.id_cliente,
      connection_ref, cliente_ref: candidate.cliente_ref,
      cancellation_order_ref: candidate.cancellation_order_id,
      status_as_of: evidence.generated_at,
      open_titles: open.length, open_amount_total: sum(open),
      overdue_titles: overdue.length, overdue_amount_total: sum(overdue),
      paid_titles_in_month: paid.length,
      paid_title_value_in_month: paidValues.some((item) => item === null) ? null : Math.round((paidValues as number[]).reduce((total, item) => total + item, 0) * 100) / 100,
      last_payment_date_in_window: dates.at(-1) ?? null,
    }];
  });
  evidence.availability.financial_data = {
    available: true, source: 'fn_areceber',
    reason: 'Títulos associados aos clientes com O.S. de cancelamento, capturados na data indicada. Valores em aberto são estado atual; pagamento_data e valor referem-se ao título, não substituem o extrato de baixas financeiras.',
  };
  evidence.filters['financial_tables'] = ['fn_areceber'];
  evidence.filters['financial_window'] = { from: evidence.period.lookback_start, to_exclusive: evidence.period.lookahead_end };
  return evidence;
}
