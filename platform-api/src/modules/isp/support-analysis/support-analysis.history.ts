import {
  SupportAnalysisCustomerHistoryLink,
  SupportAnalysisCustomerHistoryOrder,
  SupportAnalysisEvidence,
  SupportAnalysisOrder,
  SafeIxcOrder,
} from './support-analysis.types';
import { AnalysisWorkOrder, isoDate, sanitizeIxcText } from './support-analysis.helpers';
import { IxcSubject } from './support-analysis.reader';

export interface CustomerHistorySource {
  connection_id: string;
  orders: SafeIxcOrder[];
  queried_rows: number;
  deduplicated_rows: number;
  failed?: boolean;
}

export function buildCustomerHistory(
  primaryOrders: AnalysisWorkOrder[],
  sources: CustomerHistorySource[],
  catalogs: Map<string, IxcSubject[]>,
  historySourceErrors: number,
): SupportAnalysisEvidence['customer_history'] {
  const sourceByConnection = new Map(sources.map((source) => [source.connection_id, source]));
  const records: SupportAnalysisCustomerHistoryLink[] = primaryOrders.map((primary) => {
    const openedAt = timestamp(primary.data_abertura);
    const windowStart = openedAt ? shiftTimestamp(openedAt, -60) : null;
    const source = sourceByConnection.get(primary.connection_id);
    const hasUsableCustomerId = !!primary.id_cliente && /^[1-9]\d*$/.test(primary.id_cliente);
    const collectionStatus: SupportAnalysisCustomerHistoryLink['collection_status'] =
      source?.failed ? 'unavailable' : !hasUsableCustomerId ? 'no_customer_id' : !openedAt ? 'no_opening_date' : 'available';
    const limitation = collectionStatus === 'unavailable'
      ? 'A consulta do histórico por cliente falhou nesta conexão.'
      : collectionStatus === 'no_customer_id'
        ? 'A O.S. principal não contém um id_cliente válido para consulta; não é possível localizar o histórico do cliente.'
        : collectionStatus === 'no_opening_date'
          ? 'A O.S. principal não contém data_abertura válida; não é possível calcular a janela de 60 dias.'
          : null;
    const subjects = new Map((catalogs.get(primary.connection_id) ?? []).map((subject) => [subject.id, subject.name]));
    const historicalOrders = collectionStatus === 'available'
      ? (source?.orders ?? []).flatMap((history) => {
        if (history.id_cliente !== primary.id_cliente || history.id === primary.id) return [];
        const historyOpened = timestamp(history.data_abertura);
        if (!historyOpened || !windowStart || historyOpened < windowStart || historyOpened >= openedAt!) return [];
        const contractAccess = compareContractAccess(primary, history);
        const close = timestamp(history.data_fechamento);
        const daysAfterClose = close && close < openedAt! ? elapsedFullDays(close, openedAt!) : null;
        const subjectRelation: SupportAnalysisCustomerHistoryOrder['subject_relation'] = !history.id_assunto || !primary.id_assunto
          ? 'unknown'
          : history.id_assunto === primary.id_assunto ? 'same_subject' : 'different_subject';
        const recurrenceWindow = daysAfterClose !== null && daysAfterClose <= 30
          ? ([7, 15, 30] as const).find((days) => daysAfterClose <= days) ?? null
          : null;
        const initialAssessment: SupportAnalysisCustomerHistoryOrder['initial_assessment'] = contractAccess.value === 'different'
          ? 'contract_access_conflict'
          : contractAccess.value !== 'compatible'
            ? 'uncertain'
            : recurrenceWindow !== null
              ? 'possible_recurrence'
              : 'uncertain';
        return [{
          connection_id: primary.connection_id,
          id: history.id,
          evidence_ref: `${connectionRef(primary.evidence_ref)}:${history.id}`,
          id_cliente: history.id_cliente!,
          id_assunto: history.id_assunto,
          assunto: subjects.get(history.id_assunto) ?? null,
          id_contrato_kit: history.id_contrato_kit,
          id_login: history.id_login,
          contract_access_match: contractAccess.value,
          contract_access_ids: contractAccess.ids,
          subject_relation: subjectRelation,
          data_abertura: history.data_abertura,
          data_fechamento: history.data_fechamento,
          status_atual: history.status,
          id_tecnico: history.id_tecnico,
          id_atendente: history.id_atendente,
          setor: history.setor,
          mensagem: sanitizeIxcText(history.mensagem),
          resposta: sanitizeIxcText(history.mensagem_resposta),
          solucao: history.solucao ? sanitizeIxcText(history.solucao) : null,
          status_events_available: false as const,
          initial_assessment: initialAssessment,
          recurrence_window_days: recurrenceWindow,
          symptom_match: 'not_assessed' as const,
          reopening_assessment: 'not_verifiable_without_status_events' as const,
        }];
      }).sort((a, b) => (timestamp(a.data_abertura) ?? '').localeCompare(timestamp(b.data_abertura) ?? '')
        || a.id.localeCompare(b.id, 'en', { numeric: true }))
      : [];
    return {
      connection_id: primary.connection_id,
      primary_order_id: primary.id,
      primary_order_ref: primary.evidence_ref,
      id_cliente: primary.id_cliente ?? '',
      id_contrato_kit: primary.id_contrato_kit,
      id_login: primary.id_login,
      window_start: windowStart,
      window_end: openedAt,
      collection_status: collectionStatus,
      limitation,
      historical_orders: historicalOrders,
    };
  });
  const queriedRows = sources.reduce((sum, source) => sum + source.queried_rows, 0);
  const deduplicatedRows = sources.reduce((sum, source) => sum + source.deduplicated_rows, 0);
  const complete = historySourceErrors === 0 && records.every((record) => record.collection_status === 'available');
  return {
    lookback_days: 60,
    available: historySourceErrors === 0,
    complete,
    queried_rows: queriedRows,
    deduplicated_rows: deduplicatedRows,
    source_errors: historySourceErrors,
    records,
  };
}

export function appendCustomerHistoryRecurrenceCandidates(
  evidence: SupportAnalysisEvidence,
): SupportAnalysisEvidence['recurrence_candidates'] {
  const candidates = [...evidence.recurrence_candidates];
  const existing = new Set(candidates.map((item) => `${item.connection_id}\u0000${item.related_order_ref}\u0000${item.order_ref}`));
  const clienteRefs = new Map(evidence.customers.map((customer) => [`${customer.connection_id}\u0000${customer.id_cliente}`, customer.cliente_ref]));
  for (const record of evidence.customer_history.records) {
    const clienteRef = clienteRefs.get(`${record.connection_id}\u0000${record.id_cliente}`);
    if (!clienteRef) continue;
    for (const previous of record.historical_orders) {
      if (previous.initial_assessment !== 'possible_recurrence' || !previous.recurrence_window_days) continue;
      const key = `${record.connection_id}\u0000${record.primary_order_ref}\u0000${previous.evidence_ref}`;
      if (existing.has(key)) continue;
      existing.add(key);
      candidates.push({
        connection_id: record.connection_id,
        order_ref: previous.evidence_ref,
        related_order_ref: record.primary_order_ref,
        customer_ref: clienteRef,
        window_days: previous.recurrence_window_days,
        rule: previous.subject_relation === 'different_subject'
          ? 'same_contract_or_access_after_recorded_close_cross_subject'
          : 'same_contract_or_access_after_recorded_close',
        confirmed: false,
        symptom_match: 'not_assessed',
      });
    }
  }
  evidence.recurrence_candidates = candidates;
  evidence.coverage.confirmed_recurrence_count = null;
  return candidates;
}

function compareContractAccess(
  primary: SupportAnalysisOrder,
  history: SafeIxcOrder,
): { value: 'compatible' | 'different' | 'unknown'; ids: Array<'id_contrato_kit' | 'id_login'> } {
  const comparisons: Array<{ field: 'id_contrato_kit' | 'id_login'; primary: string | null; history: string | null }> = [
    { field: 'id_contrato_kit', primary: primary.id_contrato_kit, history: history.id_contrato_kit },
    { field: 'id_login', primary: primary.id_login, history: history.id_login },
  ];
  const comparable = comparisons.filter((item) => item.primary && item.history);
  if (!comparable.length) return { value: 'unknown', ids: [] };
  if (comparable.some((item) => item.primary !== item.history)) return { value: 'different', ids: comparable.map((item) => item.field) };
  return { value: 'compatible', ids: comparable.map((item) => item.field) };
}

function timestamp(value: string | null): string | null {
  if (!value) return null;
  const iso = value.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}:\d{2}))?/);
  if (iso) return `${iso[1]}T${iso[2] ?? '00:00:00'}`;
  const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}:\d{2}))?/);
  return br ? `${br[3]}-${br[2]}-${br[1]}T${br[4] ?? '00:00:00'}` : null;
}

function shiftDays(value: string, days: number): string {
  return new Date(Date.parse(`${value}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function shiftTimestamp(value: string, days: number): string {
  const [date, time = '00:00:00'] = value.split('T');
  return `${shiftDays(date, days)}T${time}`;
}

function elapsedFullDays(start: string, end: string): number {
  return Math.floor((Date.parse(end) - Date.parse(start)) / 86_400_000);
}

function connectionRef(evidenceRef: string): string {
  return evidenceRef.split(':')[0] || 'CONN-SEM-REF';
}
