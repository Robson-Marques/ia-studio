import {
  SupportAnalysisCustomerHistoryLink,
  SupportAnalysisCustomerHistoryOrder,
  SupportAnalysisEvidence,
  SafeIxcOrder,
} from './support-analysis.types';
import { AnalysisWorkOrder } from './support-analysis.helpers';
import { IxcSubject } from './support-analysis.reader';
import { sanitizeIxcSourceFields, sanitizeIxcText } from './support-analysis.sanitizer';
import { DEFAULT_LOOKBACK_DAYS } from './support-analysis.constants';

export interface CustomerHistorySource {
  connection_id: string;
  orders: SafeIxcOrder[];
  queried_rows: number;
  deduplicated_rows: number;
  failed?: boolean;
}

/**
 * Links each in-period order to every same-customer order opened in the
 * selected lookback days or after it through the extraction cutoff. Historical
 * orders are kept as source records; no recurrence or cause is inferred.
 */
export function buildCustomerHistory(
  primaryOrders: AnalysisWorkOrder[],
  sources: CustomerHistorySource[],
  catalogs: Map<string, IxcSubject[]>,
  historySourceErrors: number,
  extractionCutoffAt = new Date().toISOString(),
  lookbackDays = DEFAULT_LOOKBACK_DAYS,
): SupportAnalysisEvidence['customer_history'] {
  const sourceByConnection = new Map(sources.map((source) => [source.connection_id, source]));
  const extractionDate = dateInSaoPaulo(new Date(extractionCutoffAt));
  const records: SupportAnalysisCustomerHistoryLink[] = primaryOrders.map((primary) => {
    const openedAt = timestamp(primary.data_abertura);
    const windowStart = openedAt ? shiftTimestamp(openedAt, -lookbackDays) : null;
    const source = sourceByConnection.get(primary.connection_id);
    const hasUsableCustomerId = !!primary.id_cliente && /^[1-9]\d*$/.test(primary.id_cliente);
    const collectionStatus: SupportAnalysisCustomerHistoryLink['collection_status'] =
      source?.failed ? 'unavailable' : !hasUsableCustomerId ? 'no_customer_id' : !openedAt ? 'no_opening_date' : 'available';
    const limitation = collectionStatus === 'unavailable'
      ? 'A consulta do histórico por cliente falhou nesta conexão.'
      : collectionStatus === 'no_customer_id'
        ? 'A O.S. principal não contém id_cliente válido para consultar o histórico.'
        : collectionStatus === 'no_opening_date'
          ? `A O.S. principal não contém data_abertura válida para calcular os ${lookbackDays} dias anteriores.`
          : null;
    const subjects = new Map((catalogs.get(primary.connection_id) ?? []).map((subject) => [subject.id, subject.name]));
    const historicalOrders = collectionStatus === 'available'
      ? (source?.orders ?? []).flatMap((history): SupportAnalysisCustomerHistoryOrder[] => {
        if (history.id_cliente !== primary.id_cliente || history.id === primary.id) return [];
        const historyOpened = timestamp(history.data_abertura);
        if (!historyOpened || !windowStart || historyOpened < windowStart || historyOpened.slice(0, 10) > extractionDate) return [];
        const daysFromPrimary = Math.trunc((Date.parse(historyOpened) - Date.parse(openedAt!)) / 86_400_000);
        const relationToPrimary: SupportAnalysisCustomerHistoryOrder['relation_to_primary'] = historyOpened === openedAt
          ? 'same_timestamp' : historyOpened < openedAt! ? 'opened_before_primary' : 'opened_after_primary';
        return [{
          connection_id: primary.connection_id,
          id: history.id,
          evidence_ref: `${primary.connection_id}:${history.id}`,
          id_cliente: history.id_cliente!,
          source_fields: sanitizeIxcSourceFields(history.source_fields ?? {}),
          field_availability: fieldAvailability(history.source_fields ?? {}),
          id_assunto: history.id_assunto,
          assunto: history.id_assunto ? subjects.get(history.id_assunto) ?? null : null,
          id_contrato_kit: history.id_contrato_kit,
          id_login: history.id_login,
          data_abertura: history.data_abertura,
          data_fechamento: history.data_fechamento,
          status_atual: history.status,
          relation_to_primary: relationToPrimary,
          days_from_primary_opening: daysFromPrimary,
          id_tecnico: history.id_tecnico,
          id_atendente: history.id_atendente,
          setor: history.setor,
          mensagem: sanitizeIxcText(history.mensagem),
          resposta: sanitizeIxcText(history.mensagem_resposta),
          solucao: history.solucao ? sanitizeIxcText(history.solucao) : null,
        }];
      }).sort((a, b) => (timestamp(a.data_abertura) ?? '').localeCompare(timestamp(b.data_abertura) ?? '')
        || a.id.localeCompare(b.id, 'en', { numeric: true }))
      : [];
    return {
      connection_id: primary.connection_id,
      primary_order_id: primary.id,
      primary_order_ref: primary.evidence_ref,
      primary_id_cliente: primary.id_cliente ?? '',
      primary_data_abertura: primary.data_abertura,
      id_cliente: primary.id_cliente ?? '',
      id_contrato_kit: primary.id_contrato_kit,
      id_login: primary.id_login,
      window_start: windowStart,
      window_end: extractionDate,
      extraction_cutoff_at: extractionCutoffAt,
      extraction_date_through: extractionDate,
      linked_historical_order_count: historicalOrders.length,
      collection_status: collectionStatus,
      limitation,
      historical_orders: historicalOrders,
    };
  });
  const queriedRows = sources.reduce((sum, source) => sum + source.queried_rows, 0);
  const deduplicatedRows = sources.reduce((sum, source) => sum + source.deduplicated_rows, 0);
  const complete = historySourceErrors === 0 && records.every((record) => record.collection_status === 'available');
  return {
    lookback_days: lookbackDays,
    followup_through_extraction: true,
    available: historySourceErrors === 0,
    complete,
    queried_rows: queriedRows,
    deduplicated_rows: deduplicatedRows,
    source_errors: historySourceErrors,
    records,
  };
}

function fieldAvailability(fields: Record<string, unknown>): Record<string, 'present' | 'empty' | 'not_returned'> {
  const names = new Set([...['id', 'id_cliente', 'id_contrato_kit', 'id_login', 'id_assunto', 'setor', 'tipo', 'id_tecnico', 'id_atendente', 'mensagem', 'mensagem_resposta', 'solucao', 'id_su_diagnostico', 'id_diagnostico_especifico', 'status', 'data_abertura', 'data_agenda', 'data_agenda_final', 'data_inicio', 'data_hora_execucao', 'data_final', 'data_fechamento', 'ultima_atualizacao', 'id_estrutura', 'id_filial', 'origem_endereco_estrutura'], ...Object.keys(fields)]);
  return Object.fromEntries([...names].sort().map((name) => {
    if (!Object.prototype.hasOwnProperty.call(fields, name)) return [name, 'not_returned'];
    const value = fields[name];
    return [name, value === null || value === undefined || value === '' ? 'empty' : 'present'];
  }));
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

function dateInSaoPaulo(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values['year']}-${values['month']}-${values['day']}`;
}
