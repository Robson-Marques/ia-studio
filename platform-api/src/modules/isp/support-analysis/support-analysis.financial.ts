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

const FINANCIAL_TEXT_RULES: Array<{ code: string; pattern: RegExp }> = [
  { code: 'cancelamento_ou_rescisao', pattern: /\b(cancelamento|cancelar|cancelado|cancelada|rescis[aã]o|rescindir)\b/i },
  { code: 'retirada_ou_devolucao_de_equipamento', pattern: /\b(retirada|devolu[cç][aã]o|devolver)\b.{0,50}\b(equipamento|material|roteador|onu|ont|modem)\b/i },
  { code: 'inadimplencia_ou_atraso', pattern: /\b(inadimpl[eê]ncia|inadimplente|d[ií]vida|d[eé]bito|atraso|atrasada|vencida)\b/i },
  { code: 'cobranca_ou_fatura', pattern: /\b(cobran[cç]a|fatura|boleto|conta a receber|parcela|mensalidade)\b/i },
  { code: 'renegociacao', pattern: /\b(renegocia[cç][aã]o|renegociar|acordo financeiro)\b/i },
  { code: 'ajuste_de_valor', pattern: /\b(desconto|isen[cç][aã]o|proporcional|multa|juros|acr[eé]scimo|estorno|reembolso)\b/i },
  { code: 'bloqueio_financeiro', pattern: /\b(bloqueio|bloqueado|desbloqueio|desbloqueado)\b.{0,50}\b(financeir[oa]|inadimpl[eê]ncia|d[eé]bito|pagamento)\b/i },
  { code: 'referencia_financeira', pattern: /\b(financeir[oa]|pagamento|pagar|pago|recebimento|valor em aberto)\b/i },
];

type CandidateOrder = {
  ref: SupportAnalysisFinancialOrderRef;
  source_fields: Record<string, unknown>;
  id_cliente: string | null;
  id_contrato_kit: string | null;
  id_login: string | null;
  id_receber: string | null;
};

export function findFinancialCustomerGroups(evidence: SupportAnalysisEvidence) {
  const candidates = new Map<string, CandidateOrder>();
  const primaryOrders = evidence.orders.map((order): CandidateOrder => {
    const idReceber = scalar(order.source_fields['id_receber']) ?? scalar(order.source_fields['id_areceber']);
    const sourceFields = order.source_fields ?? {};
    const reasons = triggerReasons(order.id_assunto, order.assunto, order.mensagem, order.mensagem_resposta, order.solucao, sourceFields, idReceber);
    return {
      id_cliente: positiveIxcId(order.id_cliente),
      id_contrato_kit: order.id_contrato_kit,
      id_login: order.id_login,
      id_receber: idReceber,
      source_fields: sourceFields,
      ref: {
        connection_id: order.connection_id,
        id_os: order.id,
        evidence_ref: order.evidence_ref,
        section: 'ordens_principais',
        id_assunto: order.id_assunto,
        assunto: order.assunto,
        data_abertura: order.data_abertura,
        id_contrato_kit: order.id_contrato_kit,
        id_login: order.id_login,
        id_receber: idReceber,
        trigger_reasons: reasons,
        related_primary_refs: [],
      },
    };
  });
  for (const candidate of primaryOrders) candidates.set(candidateKey(candidate), candidate);

  const primaryRefsByHistoryOrder = new Map<string, Set<string>>();
  for (const link of evidence.customer_history.records) {
    for (const order of link.historical_orders) {
      const key = `${order.connection_id}\u0000${order.id}`;
      const refs = primaryRefsByHistoryOrder.get(key) ?? new Set<string>();
      refs.add(link.primary_order_ref);
      primaryRefsByHistoryOrder.set(key, refs);
      if (candidates.has(key)) continue;
      const sourceFields = order.source_fields ?? {};
      const idReceber = scalar(sourceFields['id_receber']) ?? scalar(sourceFields['id_areceber']);
      const reasons = triggerReasons(order.id_assunto, order.assunto ?? '', order.mensagem, order.resposta, order.solucao, sourceFields, idReceber);
      candidates.set(key, {
        id_cliente: positiveIxcId(order.id_cliente),
        id_contrato_kit: order.id_contrato_kit,
        id_login: order.id_login,
        id_receber: idReceber,
        source_fields: sourceFields,
        ref: {
          connection_id: order.connection_id,
          id_os: order.id,
          evidence_ref: order.evidence_ref,
          section: 'historico_clientes',
          id_assunto: order.id_assunto,
          assunto: order.assunto,
          data_abertura: order.data_abertura,
          id_contrato_kit: order.id_contrato_kit,
          id_login: order.id_login,
          id_receber: idReceber,
          trigger_reasons: reasons,
          related_primary_refs: [...(primaryRefsByHistoryOrder.get(key) ?? [])],
        },
      });
    }
  }
  for (const [key, candidate] of candidates) {
    candidate.ref.related_primary_refs = [...(primaryRefsByHistoryOrder.get(key) ?? [])];
  }

  const grouped = new Map<string, CandidateOrder[]>();
  for (const candidate of candidates.values()) {
    const key = customerKey(candidate);
    const group = grouped.get(key) ?? [];
    group.push(candidate);
    grouped.set(key, group);
  }

  return [...grouped.values()]
    .filter((orders) => orders.some((order) => order.ref.trigger_reasons.length > 0))
    .map((orders) => {
      const first = orders[0];
      const triggerOrders = orders.filter((order) => order.ref.trigger_reasons.length > 0).map((order) => order.ref);
      return {
        connection_id: first.ref.connection_id,
        connection_name: evidence.connections.find((connection) => connection.id === first.ref.connection_id)?.name ?? first.ref.connection_id,
        id_cliente: first.id_cliente,
        os_com_referencia_financeira: triggerOrders,
        os_relacionadas_do_cliente: orders.map((order) => order.ref),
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
  if (group.id_cliente === null) limitations.add('A O.S. com referência financeira não tem ID de cliente disponível; contratos e títulos não foram consultados.');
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
  const eventSnapshots = group.os_com_referencia_financeira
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
    limitations.add('Uma ou mais referências id_receber das O.S. não aparecem entre os títulos em aberto consultados; podem apontar para título fechado, recebido, cancelado ou indisponível.');
  }
  if (eventSnapshots.length) {
    limitations.add('A situação financeira exata na data de cada O.S. com referência financeira não é reconstruível sem histórico temporal dos títulos e contratos.');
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
  const triggerOrderCount = new Set(customers.flatMap((customer) => customer.os_com_referencia_financeira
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
  if (customers.length === 0 && accessGranted) limitations.add('Nenhuma O.S. principal ou histórica apresentou os critérios documentados de referência financeira.');
  if (customers.some((customer) => customer.situacao_por_evento.length > 0)) {
    limitations.add('A situação financeira histórica na data de cada O.S. não pode ser reconstruída com o snapshot atual de títulos e contratos.');
  }
  return {
    schema_version: 'newnet-ixc-support-financial/1.1',
    title_selection: status === 'not_triggered' || status === 'not_authorized' ? null : {
      scope: 'open_only',
      filters: OPEN_RECEIVABLE_FILTERS,
      meaning: 'Títulos liberados no IXC (liberado = S), excluindo cancelados (status C) e recebidos/baixados (status R), conforme a definição existente de boleto em aberto.',
    },
    status,
    collected_at: collectionAt,
    trigger_rule: 'Assunto com nome de cancelamento ou assunto ID 6 (CANCELAMENTO da Newnet), referência a recebimento na O.S. ou menção financeira em abertura, resposta, solução e campos textuais disponíveis; todos os assuntos do histórico do cliente também são examinados.',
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
    limitations: [...limitations],
  };
}

function triggerReasons(
  subjectId: string | null,
  subjectName: string,
  message: string,
  response: string,
  solution: string | null,
  fields: Record<string, unknown>,
  idReceber: string | null,
): string[] {
  const text = [subjectName, message, response, solution ?? '', ...Object.entries(fields)
    .filter(([key]) => /(mensagem|resposta|solucao|descri|motivo|obs|financeir|cobranca|proporcional|cancelamento)/i.test(key))
    .map(([, value]) => typeof value === 'string' || typeof value === 'number' ? String(value) : '')].join(' ');
  const normalized = normalize(text);
  const normalizedSubject = normalize(subjectName);
  const reasons = new Set<string>();
  if (normalizedSubject.includes('cancel')) reasons.add('assunto_cancelamento');
  // The Newnet catalog identifies subject ID 6 as CANCELAMENTO; this explicit
  // rule keeps the financial lookup active even if the catalog label is absent.
  if (subjectId === '6') reasons.add('assunto_id_6_cancelamento');
  for (const rule of FINANCIAL_TEXT_RULES) if (rule.pattern.test(normalized)) reasons.add(rule.code);
  if (/\b(retirada|devolu[cç][aã]o|devolver)\b.{0,50}\b(equipamento|material|roteador|onu|ont|modem)\b/i.test(normalized)) {
    reasons.add('retirada_ou_devolucao_de_equipamento');
  }
  if (idReceber && !/^0+$/.test(idReceber)) reasons.add('id_titulo_financeiro_na_os');
  return [...reasons];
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
