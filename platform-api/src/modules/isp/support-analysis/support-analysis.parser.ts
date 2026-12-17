import { BadRequestException } from '@nestjs/common';
import { AnalysisWorkOrder, sanitizeIxcText } from './support-analysis.helpers';
import { SupportAnalysisOrderReview, SupportAnalysisResult } from './support-analysis.types';

export function parseAndValidate(
  content: string,
  validIds: Set<string>,
  validRefs: Set<string>,
  sourceText: Map<string, string>,
  cancellationById: Map<string, { cliente_ref: string; preceding_order_ids: string[] }>,
  validHistoryPairs: Map<string, Set<string>> = new Map(),
  allowedReviewIds: Set<string> = validIds,
): SupportAnalysisResult {
  const json = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(json) as Record<string, unknown>; }
  catch { throw new BadRequestException('A IA retornou um formato inválido; nenhum relatório parcial foi marcado como concluído.'); }
  const orderReviews = Array.isArray(raw['order_reviews']) ? raw['order_reviews'].flatMap((item) => {
    const row = asRecord(item);
    const orderRef = text(row['order_ref']);
    if (!allowedReviewIds.has(orderRef)) return [];
    return [{
      order_ref: orderRef,
      problem_reported: safeTextOrNull(row['problem_reported']),
      actions_taken: safeTextOrNull(row['actions_taken']),
      outcome: safeTextOrNull(row['outcome']),
      recorded_facts: safeStrings(row['recorded_facts']),
      hypotheses: safeStrings(row['hypotheses']),
      confidence: confidence(row['confidence']),
      review_status: 'analyzed' as const,
    }];
  }) : [];
  const findings = Array.isArray(raw['findings']) ? raw['findings'].map((item) => {
    const row = asRecord(item);
    return {
      title: safeText(row['title'], 'Achado'),
      recorded_facts: safeStrings(row['recorded_facts']),
      hypotheses: safeStrings(row['hypotheses']),
      evidence_ids: ids(row['evidence_ids'], validIds),
      confidence: confidence(row['confidence']),
    };
  }).filter((item) => item.evidence_ids.length > 0) : [];
  const cancellationCases = Array.isArray(raw['cancellation_cases']) ? raw['cancellation_cases'].map((item) => {
    const row = asRecord(item);
    const reference = text(row['cliente_ref']);
    const cancellationOrderIds = validRefs.has(reference)
      ? ids(row['cancellation_order_ids'], new Set(cancellationById.keys()))
        .filter((id) => cancellationById.get(id)?.cliente_ref === reference)
      : [];
    const documentedReasons = Array.isArray(row['documented_reasons'])
      ? row['documented_reasons'].map((value) => asRecord(value)).flatMap((reason) => {
        const cancellationOrderId = text(reason['cancellation_order_id']);
        const reasonText = safeText(reason['reason']);
        const belongsToCase = cancellationOrderIds.includes(cancellationOrderId);
        const appearsInSource = reasonText.length >= 4
          && normalizeReason(sourceText.get(cancellationOrderId) ?? '').includes(normalizeReason(reasonText));
        return belongsToCase && appearsInSource ? [{ cancellation_order_id: cancellationOrderId, reason: reasonText }] : [];
      })
      : [];
    const relatedEvidence = new Set([
      ...cancellationOrderIds,
      ...cancellationOrderIds.flatMap((id) => cancellationById.get(id)?.preceding_order_ids ?? []),
    ]);
    return {
      cliente_ref: validRefs.has(reference) ? reference : '',
      cancellation_order_ids: cancellationOrderIds,
      documented_reasons: documentedReasons,
      hypotheses: safeStrings(row['hypotheses']),
      preceding_order_ids: ids(row['preceding_order_ids'], new Set([...relatedEvidence].filter((id) => !cancellationOrderIds.includes(id)))),
      evidence_ids: ids(row['evidence_ids'], new Set([...relatedEvidence].filter((id) => validIds.has(id)))),
    };
  }).filter((item) => item.cliente_ref && item.cancellation_order_ids.length > 0) : [];
  const customerHistoryReviews = Array.isArray(raw['customer_history_reviews']) ? raw['customer_history_reviews'].flatMap((item) => {
    const row = asRecord(item);
    const primaryRef = text(row['primary_order_ref']);
    const historicalRef = text(row['historical_order_ref']);
    if (!validHistoryPairs.get(primaryRef)?.has(historicalRef)) return [];
    const classification: SupportAnalysisResult['customer_history_reviews'][number]['classification'] = row['classification'] === 'possible_recurrence'
      || row['classification'] === 'possible_duplicate' || row['classification'] === 'new_demand'
      ? row['classification'] : 'uncertain';
    return [{
      primary_order_ref: primaryRef,
      historical_order_ref: historicalRef,
      classification,
      symptom_comparison: safeTextOrNull(row['symptom_comparison']),
      previous_resolution: safeTextOrNull(row['previous_resolution']),
      evidence_summary: safeText(row['evidence_summary'], 'A IA não apresentou evidência suficiente para classificar a relação.'),
      confidence: confidence(row['confidence']),
      reopening_status: 'not_verifiable_without_status_events' as const,
    }];
  }) : [];
  const reviewedHistoryPairs = new Set(customerHistoryReviews.map((item) => `${item.primary_order_ref}\u0000${item.historical_order_ref}`));
  for (const [primaryRef, historyRefs] of validHistoryPairs) {
    if (!allowedReviewIds.has(primaryRef)) continue;
    for (const historicalRef of historyRefs) {
      const key = `${primaryRef}\u0000${historicalRef}`;
      if (reviewedHistoryPairs.has(key)) continue;
      customerHistoryReviews.push({
        primary_order_ref: primaryRef,
        historical_order_ref: historicalRef,
        classification: 'uncertain',
        symptom_comparison: null,
        previous_resolution: null,
        evidence_summary: 'A IA não retornou avaliação para este par; a relação permanece incerta.',
        confidence: 'baixa',
        reopening_status: 'not_verifiable_without_status_events',
      });
    }
  }
  return {
    summary: safeText(raw['summary'], 'A análise não apresentou um resumo textual.'),
    order_reviews: orderReviews,
    findings,
    cancellation_cases: cancellationCases,
    data_gaps: safeStrings(raw['data_gaps']),
    customer_history_reviews: customerHistoryReviews,
  };
}

export function textByEvidenceRef(orders: AnalysisWorkOrder[]): Map<string, string> {
  const texts = new Map<string, string>();
  for (const order of orders) {
    const value = [sanitizeIxcText(order.mensagem), sanitizeIxcText(order.mensagem_resposta)].filter(Boolean).join(' ');
    texts.set(order.evidence_ref, [texts.get(order.evidence_ref), value].filter(Boolean).join(' '));
  }
  return texts;
}

export function aggregateOrderReviews(
  reports: SupportAnalysisResult[],
  orders: AnalysisWorkOrder[],
): SupportAnalysisOrderReview[] {
  const byRef = new Map<string, SupportAnalysisOrderReview[]>();
  for (const report of reports) {
    for (const review of report.order_reviews) {
      const list = byRef.get(review.order_ref) ?? [];
      list.push(review);
      byRef.set(review.order_ref, list);
    }
  }
  const uniqueOrders = [...new Map(orders.map((order) => [order.evidence_ref, order])).values()];
  return uniqueOrders.map((order) => {
    const reviews = byRef.get(order.evidence_ref) ?? [];
    if (!reviews.length) {
      return {
        order_ref: order.evidence_ref,
        problem_reported: null,
        actions_taken: null,
        outcome: null,
        recorded_facts: [],
        hypotheses: [],
        confidence: 'baixa',
        review_status: 'not_returned',
      };
    }
    return {
      order_ref: order.evidence_ref,
      problem_reported: joinUnique(reviews.map((item) => item.problem_reported)),
      actions_taken: joinUnique(reviews.map((item) => item.actions_taken)),
      outcome: joinUnique(reviews.map((item) => item.outcome)),
      recorded_facts: uniqueStrings(reviews.flatMap((item) => item.recorded_facts)),
      hypotheses: uniqueStrings(reviews.flatMap((item) => item.hypotheses)),
      confidence: reviews.some((item) => item.confidence === 'baixa')
        ? 'baixa'
        : reviews.some((item) => item.confidence === 'media') ? 'media' : 'alta',
      review_status: 'analyzed',
    };
  });
}

export function splitByJsonSize<T>(values: T[], maxChars: number): T[][] {
  const groups: T[][] = [];
  let group: T[] = [];
  let size = 0;
  for (const value of values) {
    const nextSize = JSON.stringify(value).length;
    if (group.length && size + nextSize > maxChars) { groups.push(group); group = []; size = 0; }
    group.push(value); size += nextSize;
  }
  if (group.length) groups.push(group);
  return groups;
}

export function emptyAnalysisResult(): SupportAnalysisResult {
  return {
    summary: 'Nenhuma O.S. finalizada foi encontrada para o período e conexões consultados.',
    order_reviews: [], findings: [], cancellation_cases: [], data_gaps: [], customer_history_reviews: [],
  };
}

export function aggregateCustomerHistoryReviews(reports: SupportAnalysisResult[]): SupportAnalysisResult['customer_history_reviews'] {
  const unique = new Map<string, SupportAnalysisResult['customer_history_reviews'][number]>();
  for (const report of reports) {
    for (const item of report.customer_history_reviews ?? []) {
      const key = `${item.primary_order_ref}\u0000${item.historical_order_ref}`;
      if (!unique.has(key)) unique.set(key, item);
    }
  }
  return [...unique.values()];
}

function asRecord(value: unknown): Record<string, unknown> { return value && typeof value === 'object' ? value as Record<string, unknown> : {}; }
function text(value: unknown, fallback = ''): string { return typeof value === 'string' && value.trim() ? value.trim() : fallback; }
function safeText(value: unknown, fallback = ''): string {
  const cleaned = typeof value === 'string' ? sanitizeIxcText(value) : '';
  return cleaned || fallback;
}
function safeTextOrNull(value: unknown): string | null { return safeText(value) || null; }
function safeStrings(value: unknown): string[] { return Array.isArray(value) ? value.map((item) => safeText(item)).filter(Boolean) : []; }
function ids(value: unknown, valid: Set<string>): string[] { return [...new Set(strings(value).filter((id) => valid.has(id)))]; }
function strings(value: unknown): string[] { return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean) : []; }
function confidence(value: unknown): 'alta' | 'media' | 'baixa' {
  return value === 'alta' || value === 'media' ? value : 'baixa';
}
function uniqueStrings(values: string[]): string[] { return [...new Set(values.map((value) => value.trim()).filter(Boolean))]; }
function joinUnique(values: Array<string | null>): string | null {
  const joined = uniqueStrings(values.filter((value): value is string => !!value)).join(' · ');
  return joined || null;
}
function normalizeReason(value: string): string { return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
