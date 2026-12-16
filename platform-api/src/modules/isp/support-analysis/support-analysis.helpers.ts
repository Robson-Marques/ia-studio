import { SupportAnalysisEvidence, SupportAnalysisOrder, SupportAnalysisSubjectTotal, SupportSubjectCategory, SafeIxcOrder } from './support-analysis.types';
import type { IxcConnectionSubjects } from './support-analysis.reader';

export interface AnalysisWorkOrder extends SupportAnalysisOrder {
  mensagem: string;
  mensagem_resposta: string;
}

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
  // Cobre os N dias anteriores desde o início do mês, permitindo calcular a
  // janela anterior de cada O.S. de cancelamento sem perder dados do começo.
  const lookbackStart = new Date(Math.max(Date.UTC(year, 0, 1), monthStart.getTime() - lookbackDays * 86_400_000));
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return {
    start: iso(monthStart),
    end: iso(monthEnd),
    end_exclusive: iso(nextMonthStart),
    lookback_start: iso(lookbackStart),
  };
}

export function buildEvidence(
  year: number,
  month: number,
  lookbackDays: number,
  sources: IxcConnectionSubjects[],
  rawOrders: Array<{ connection_id: string; connection_name: string; subject_name: string; category: SupportSubjectCategory; order: SafeIxcOrder }>,
) {
  const clientKeys = [...new Set(rawOrders.map(({ connection_id, order }) => `${connection_id}\u0000${order.id_cliente}`))].sort();
  const clientRef = new Map(clientKeys.map((key, index) => [key, `CLI-${String(index + 1).padStart(4, '0')}`]));
  const connectionKeys = [...new Set(rawOrders.map(({ connection_id }) => connection_id))].sort();
  const connectionRef = new Map(connectionKeys.map((key, index) => [key, `CONN-${String(index + 1).padStart(3, '0')}`]));
  const orders: AnalysisWorkOrder[] = rawOrders.map(({ connection_id, connection_name, subject_name, category, order }) => ({
    connection_id,
    connection_name,
    id: order.id,
    evidence_ref: `${connectionRef.get(connection_id)}:${order.id}`,
    id_cliente: order.id_cliente,
    cliente_ref: clientRef.get(`${connection_id}\u0000${order.id_cliente}`)!,
    id_assunto: order.id_assunto,
    assunto: subject_name,
    categoria: category,
    data_abertura: order.data_abertura,
    data_fechamento: order.data_fechamento,
    data_final: order.data_final,
    id_tecnico: order.id_tecnico,
    setor: order.setor,
    id_ticket: order.id_ticket,
    mensagem: sanitizeIxcText(order.mensagem),
    mensagem_resposta: sanitizeIxcText(order.mensagem_resposta),
    mensagem_sanitizada: sanitizeIxcText(order.mensagem),
    resposta_sanitizada: sanitizeIxcText(order.mensagem_resposta),
  })).sort((a, b) => a.connection_id.localeCompare(b.connection_id) || a.id_cliente.localeCompare(b.id_cliente) || (isoDate(a.data_fechamento) ?? '').localeCompare(isoDate(b.data_fechamento) ?? '') || a.id.localeCompare(b.id));

  const bounds = monthBounds(year, month, lookbackDays);
  const isMonthly = (order: SupportAnalysisOrder) => {
    const date = isoDate(order.data_fechamento);
    return !!date && date >= bounds.start && date < bounds.end_exclusive;
  };
  const monthlyOrders = orders.filter(isMonthly);
  const customers = new Map<string, { connection_id: string; id_cliente: string; cliente_ref: string; order_ids: string[] }>();
  const byDate = new Map<string, string[]>();
  for (const order of orders) {
    const key = `${order.connection_id}\u0000${order.id_cliente}`;
    const group = customers.get(key) ?? {
      connection_id: order.connection_id,
      id_cliente: order.id_cliente,
      cliente_ref: order.cliente_ref,
      order_ids: [],
    };
    group.order_ids.push(order.evidence_ref);
    customers.set(key, group);
    const date = isoDate(order.data_fechamento) ?? 'data-ausente';
    const ids = byDate.get(date) ?? [];
    ids.push(order.evidence_ref);
    byDate.set(date, ids);
  }

  const cancellationCandidates = monthlyOrders.filter((order) => order.categoria === 'CANCELAMENTO').map((cancel) => {
    const cancelledAt = isoDate(cancel.data_fechamento);
    const cutoff = cancelledAt ? new Date(new Date(`${cancelledAt}T00:00:00Z`).getTime() - lookbackDays * 86_400_000).toISOString().slice(0, 10) : null;
    const preceding = orders.filter((candidate) => {
      if (candidate.connection_id !== cancel.connection_id || candidate.id_cliente !== cancel.id_cliente || candidate.id === cancel.id) return false;
      const date = isoDate(candidate.data_fechamento);
      return !!date && !!cancelledAt && !!cutoff && date >= cutoff && date < cancelledAt;
    });
    return {
      connection_id: cancel.connection_id,
      id_cliente: cancel.id_cliente,
      cliente_ref: cancel.cliente_ref,
      cancellation_order_id: cancel.evidence_ref,
      cancellation_subject_id: cancel.id_assunto,
      cancellation_date: cancelledAt,
      preceding_order_ids: preceding.map((order) => order.evidence_ref),
    };
  });

  const evidence: SupportAnalysisEvidence = {
    period: { year, month, start: bounds.start, end: bounds.end, lookback_start: bounds.lookback_start, lookback_days: lookbackDays },
    coverage: {
      connection_count: sources.length,
      subject_count: sources.reduce((sum, source) => sum + source.subjects.length, 0),
      order_count: orders.length,
      client_count: customers.size,
      monthly_order_count: monthlyOrders.length,
      lookback_order_count: orders.length - monthlyOrders.length,
    },
    connections: sources.map(({ connection, subjects }) => ({
      id: connection.id,
      name: connection.name,
      provider_key: connection.provider_key,
      subjects: subjects.map(({ id, name, category }) => ({ id, name, category })),
    })),
    customers: [...customers.values()],
    by_date: [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, order_ids]) => ({ date, order_ids })),
    orders: orders.map(({ mensagem: _message, mensagem_resposta: _reply, ...metadata }) => metadata),
    cancellation_candidates: cancellationCandidates,
  };
  return { evidence, workOrders: orders, monthlyOrders };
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
