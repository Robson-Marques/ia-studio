import {
  SupportAnalysisEvidence,
  SupportAnalysisFinancialCustomer,
  SupportAnalysisFinancialEvidence,
  SupportAnalysisFinancialOrderRef,
  SupportAnalysisFinancialQuery,
} from './support-analysis.types';

/** Open-title definition already used by the IXC boleto operations. */
export const OPEN_RECEIVABLE_FILTERS = [
  { field: 'liberado', operator: '=', value: 'S' },
  { field: 'status', operator: '!=', value: 'C' },
  { field: 'status', operator: '!=', value: 'R' },
] as const;

type CandidateOrder = {
  ref: SupportAnalysisFinancialOrderRef;
  source_fields: Record<string, unknown>;
  id_cliente: string | null;
  id_contrato_kit: string | null;
  id_login: string | null;
  id_receber: string | null;
};

export function findFinancialCustomerGroups(evidence: SupportAnalysisEvidence) {
  const primaryByCustomer = new Map<string, CandidateOrder[]>();
  for (const order of evidence.orders) {
    const reasons = financialSubjectReasons(order.assunto);
    if (!reasons.length) continue;
    const candidate = candidateFromPrimary(order, reasons);
    const key = customerKey(candidate);
    const group = primaryByCustomer.get(key) ?? [];
    group.push(candidate);
    primaryByCustomer.set(key, group);
  }

  const relatedByCustomer = new Map<string, CandidateOrder[]>();
  for (const order of evidence.cancelamentos_e_retiradas_relacionados.records) {
    const candidate = candidateFromRelated(order);
    const key = customerKey(candidate);
    const group = relatedByCustomer.get(key) ?? [];
    group.push(candidate);
    relatedByCustomer.set(key, group);
  }

  return [...primaryByCustomer.entries()].map(([key, primary]) => {
    const related = relatedByCustomer.get(key) ?? [];
    const first = primary[0];
    const seen = new Set<string>();
    const relatedOrders = [...primary, ...related].filter((candidate) => {
      const orderKey = candidateKey(candidate);
      if (seen.has(orderKey)) return false;
      seen.add(orderKey);
      return true;
    });
    return {
      connection_id: first.ref.connection_id,
      connection_name: evidence.connections.find((connection) => connection.id === first.ref.connection_id)?.name ?? first.ref.connection_id,
      id_cliente: first.id_cliente,
      ordens_acionadoras: primary.map((candidate) => candidate.ref),
      os_relacionadas_do_cliente: relatedOrders.map((candidate) => candidate.ref),
    };
  });
}

export function emptyFinancialQuery(status: SupportAnalysisFinancialCustomer['contratos']['status']): SupportAnalysisFinancialCustomer['contratos'] {
  return { status, queried_rows: 0, unique_records: 0, deduplicated_rows: 0, records: [], limitation: null };
}

export function financialCustomerFromScan(
  group: ReturnType<typeof findFinancialCustomerGroups>[number],
  contracts: SupportAnalysisFinancialQuery,
  titles: SupportAnalysisFinancialQuery,
): SupportAnalysisFinancialCustomer {
  const limitations = new Set<string>();
  if (contracts.limitation) limitations.add(contracts.limitation);
  if (titles.limitation) limitations.add(titles.limitation);
  if (group.id_cliente === null) limitations.add('A O.S. acionadora do financeiro não tem ID de cliente disponível; contratos e títulos não foram consultados.');
  const contractsById = new Set(contracts.records.map((contract) => contract.id));
  for (const order of group.os_relacionadas_do_cliente) {
    const orderContractId = positiveIxcId(order.id_contrato_kit);
    if (orderContractId && contracts.status === 'complete' && !contractsById.has(orderContractId)) {
      limitations.add(`O contrato ${orderContractId} informado na O.S. ${order.id_os} não foi localizado no cadastro cliente_contrato consultado; nenhum vínculo foi presumido.`);
    }
  }
  for (const title of titles.records) {
    if (titleContractIds(title.source_fields).length > 1) {
      limitations.add(`O título ${title.id} contém mais de um ID de contrato positivo nos campos do IXC; os valores originais foram mantidos separados e o grupo não escolhe um contrato.`);
    }
  }
  const titleById = new Map(titles.records.map((title) => [title.id, title]));
  const orderTitleLinks = group.os_relacionadas_do_cliente.flatMap((order) => {
    if (!order.id_receber || /^0+$/.test(order.id_receber)) return [];
    const title = titleById.get(order.id_receber);
    return [{
      os_ref: order.evidence_ref,
      id_receber: order.id_receber,
      titulo_localizado: !!title,
      id_contrato_do_titulo: title ? titleContractId(title.source_fields) : null,
    }];
  });
  const eventSnapshots = group.ordens_acionadoras
    .map((order) => ({
      os_ref: order.evidence_ref,
      data_evento: order.data_abertura,
      financeira_na_data_do_evento: 'nao_reconstruivel_com_as_fontes_consultadas' as const,
      motivo: 'cliente_contrato e fn_areceber retornam o estado consultado; a collection disponível não documenta histórico de versões do contrato nem movimentações financeiras por data.',
      motivos_do_gatilho: order.trigger_reasons,
    }));
  const status: SupportAnalysisFinancialCustomer['status'] = group.id_cliente === null
    ? 'no_customer_id'
    : contracts.status === 'complete' && titles.status === 'complete' ? 'complete'
      : contracts.status === 'failed' && titles.status === 'failed' ? 'failed' : 'partial';
  if (orderTitleLinks.some((link) => !link.titulo_localizado)) {
    limitations.add('Uma ou mais referências id_receber das O.S. não aparecem entre os títulos em aberto consultados; a referência pode ser inválida ou o título pode estar fechado, recebido, cancelado ou indisponível.');
  }
  if (eventSnapshots.length) {
    limitations.add('A situação financeira exata na data de cada O.S. acionadora não é reconstruível sem histórico temporal dos títulos e contratos.');
  }
  return {
    ...group,
    status,
    contratos: contracts,
    titulos: titles,
    vinculos_os_titulo: orderTitleLinks,
    situacao_por_evento: eventSnapshots,
    limitacoes: [...limitations],
  };
}

export function buildFinancialEvidence(
  customers: SupportAnalysisFinancialCustomer[],
  accessGranted: boolean,
  collectionAt = new Date().toISOString(),
): SupportAnalysisFinancialEvidence {
  const triggerOrderCount = new Set(customers.flatMap((customer) => customer.ordens_acionadoras
    .map((order) => `${order.connection_id}\u0000${order.id_os}`))).size;
  const uniqueTitles = new Set(customers.flatMap((customer) => customer.titulos.records
    .map((title) => `${customer.connection_id}\u0000${title.id}`)));
  const allQueries = customers.flatMap((customer) => [customer.contratos, customer.titulos]);
  const hasPartial = customers.some((customer) => customer.status !== 'complete');
  const status: SupportAnalysisFinancialEvidence['status'] = !accessGranted
    ? 'not_authorized'
    : customers.length === 0 ? 'not_triggered' : hasPartial ? 'partial' : 'complete';
  const limitations = new Set<string>();
  for (const customer of customers) for (const limitation of customer.limitacoes) limitations.add(limitation);
  if (!accessGranted) limitations.add('A permissão ISP de consulta financeira não estava concedida; nenhuma tabela financeira foi consultada.');
  if (customers.length === 0 && accessGranted) limitations.add('Nenhuma O.S. principal finalizada de cancelamento ou retirada de material foi encontrada; nenhuma tabela financeira foi consultada.');
  if (customers.some((customer) => customer.situacao_por_evento.length > 0)) {
    limitations.add('A situação financeira histórica na data de cada O.S. não pode ser reconstruída com o snapshot atual de títulos e contratos.');
  }
  return {
    schema_version: 'newnet-ixc-support-financial/1.2',
    title_selection: status === 'not_triggered' || status === 'not_authorized' ? null : {
      scope: 'open_only',
      filters: OPEN_RECEIVABLE_FILTERS,
      meaning: 'Títulos liberados no IXC (liberado = S), excluindo cancelados (status C) e recebidos/baixados (status R), conforme a definição existente de boleto em aberto.',
    },
    status,
    collected_at: collectionAt,
    trigger_rule: 'Consulta financeira apenas para clientes com O.S. principal finalizada cujo nome de assunto do catálogo contenha cancelamento ou retirada de material. Registros históricos e textos de outros assuntos não acionam a consulta.',
    trigger_order_count: triggerOrderCount,
    customer_count: customers.length,
    queried_contract_rows: allQueries.filter((_, index) => index % 2 === 0).reduce((sum, query) => sum + query.queried_rows, 0),
    queried_title_rows: allQueries.filter((_, index) => index % 2 === 1).reduce((sum, query) => sum + query.queried_rows, 0),
    unique_title_count: uniqueTitles.size,
    deduplicated_title_rows: customers.reduce((sum, customer) => sum + customer.titulos.deduplicated_rows, 0),
    payment_history: {
      available: false,
      source: null,
      reason: 'A coleção recebida documenta a leitura de fn_areceber e seus campos de pagamento/baixa, mas não documenta uma rota de leitura de movimentações/recebimentos. A rota fn_areceber_recebimentos_baixas_novo é de escrita e não é chamada. Os valores e datas presentes no título são preservados como snapshot; isso não equivale ao histórico de cada baixa.',
    },
    customers,
    balance_by_due_date: status === 'not_authorized' || status === 'not_triggered'
      ? null : summarizeOpenBalances(customers, collectionAt, status),
    limitations: [...limitations],
  };
}

export function financialSubjectReasons(subjectName: string | null | undefined): string[] {
  const normalized = normalize(subjectName ?? '');
  const reasons: string[] = [];
  if (normalized.includes('cancel')) reasons.push('assunto_cancelamento');
  if (normalized.includes('retirada') && normalized.includes('material')) reasons.push('assunto_retirada_de_material');
  return reasons;
}

function candidateFromPrimary(order: SupportAnalysisEvidence['orders'][number], reasons: string[]): CandidateOrder {
  const sourceFields = order.source_fields ?? {};
  const idReceber = scalar(sourceFields['id_receber']) ?? scalar(sourceFields['id_areceber']);
  return {
    id_cliente: positiveIxcId(order.id_cliente), id_contrato_kit: order.id_contrato_kit, id_login: order.id_login,
    id_receber: idReceber, source_fields: sourceFields,
    ref: {
      connection_id: order.connection_id, id_os: order.id, evidence_ref: order.evidence_ref,
      section: 'ordens_principais_fechadas', id_assunto: order.id_assunto, assunto: order.assunto,
      data_abertura: order.data_abertura, id_contrato_kit: order.id_contrato_kit, id_login: order.id_login,
      id_receber: idReceber, trigger_reasons: reasons, related_primary_refs: [order.evidence_ref],
    },
  };
}

function candidateFromRelated(order: SupportAnalysisEvidence['cancelamentos_e_retiradas_relacionados']['records'][number]): CandidateOrder {
  const sourceFields = order.source_fields ?? {};
  const idReceber = scalar(sourceFields['id_receber']) ?? scalar(sourceFields['id_areceber']);
  return {
    id_cliente: positiveIxcId(order.id_cliente), id_contrato_kit: order.id_contrato_kit, id_login: order.id_login,
    id_receber: idReceber, source_fields: sourceFields,
    ref: {
      connection_id: order.connection_id, id_os: order.id, evidence_ref: order.evidence_ref,
      section: 'cancelamentos_e_retiradas_relacionados', id_assunto: order.id_assunto,
      assunto: order.assunto, data_abertura: order.data_abertura, id_contrato_kit: order.id_contrato_kit,
      id_login: order.id_login, id_receber: idReceber, trigger_reasons: [], related_primary_refs: order.primary_order_refs,
    },
  };
}

function candidateKey(candidate: CandidateOrder): string {
  return `${candidate.ref.connection_id}\u0000${candidate.ref.id_os}`;
}

function customerKey(candidate: CandidateOrder): string {
  return `${candidate.ref.connection_id}\u0000${candidate.id_cliente ?? `sem_cliente:${candidate.ref.id_os}`}`;
}

function scalar(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const result = String(value).trim();
  return result || null;
}

function positiveIxcId(value: unknown): string | null {
  const id = scalar(value);
  return id && /^[1-9]\d*$/.test(id) ? id : null;
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function summarizeOpenBalances(
  customers: SupportAnalysisFinancialCustomer[],
  collectedAt: string,
  status: 'complete' | 'partial',
) {
  const asOf = localDate(collectedAt);
  const totals = {
    status,
    as_of: asOf,
    overdue_open_amount: 0,
    due_or_future_open_amount: 0,
    missing_due_date_open_amount: 0,
    overdue_open_title_count: 0,
    due_or_future_open_title_count: 0,
    missing_due_date_open_title_count: 0,
    formula: 'Somente títulos retornados pela consulta de títulos em aberto (liberado = S, status diferente de C e R). Soma de valor_aberto > 0, agrupada pela data_vencimento em relação à data local da coleta.',
  };
  const unique = new Set<string>();
  for (const customer of customers) for (const title of customer.titulos.records) {
    const key = `${customer.connection_id}\u0000${title.id}`;
    if (unique.has(key)) continue;
    unique.add(key);
    const amount = money(title.source_fields['valor_aberto']);
    if (amount === null || amount <= 0) continue;
    const due = dateOnly(scalar(title.source_fields['data_vencimento']));
    if (!due) {
      totals.missing_due_date_open_amount += amount;
      totals.missing_due_date_open_title_count += 1;
    } else if (due < asOf) {
      totals.overdue_open_amount += amount;
      totals.overdue_open_title_count += 1;
    } else {
      totals.due_or_future_open_amount += amount;
      totals.due_or_future_open_title_count += 1;
    }
  }
  totals.overdue_open_amount = roundCurrency(totals.overdue_open_amount);
  totals.due_or_future_open_amount = roundCurrency(totals.due_or_future_open_amount);
  totals.missing_due_date_open_amount = roundCurrency(totals.missing_due_date_open_amount);
  return totals;
}

function money(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!text) return null;
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function dateOnly(value: string | null): string | null {
  if (!value) return null;
  const iso = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const br = value.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}

function localDate(value: string): string {
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values['year']}-${values['month']}-${values['day']}`;
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function titleContractId(fields: Record<string, unknown>): string | null {
  const ids = titleContractIds(fields);
  return ids.length === 1 ? ids[0] : null;
}

function titleContractIds(fields: Record<string, unknown>): string[] {
  return [...new Set([
    positiveIxcId(fields['id_contrato']),
    positiveIxcId(fields['id_contrato_principal']),
    positiveIxcId(fields['id_contrato_avulso']),
  ].filter((id): id is string => id !== null))];
}
