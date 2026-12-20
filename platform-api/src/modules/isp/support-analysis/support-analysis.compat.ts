import { SupportAnalysisCollectionCheckpoint, SupportAnalysisEvidence } from './support-analysis.types';

/** Only the current raw-collection contract can resume without re-reading IXC. */
export function reusableSupportEvidence(value: unknown): SupportAnalysisEvidence | null {
  const saved = object(value);
  if (!saved || saved['schema_version'] !== '5.0'
    || !object(saved['period']) || !object(saved['coverage'])
    || !Array.isArray(saved['connections']) || !Array.isArray(saved['customers'])
    || !Array.isArray(saved['orders']) || !object(saved['customer_history'])
    || !Array.isArray(object(saved['customer_history'])?.['records'])) return null;
  const orders = saved['orders'] as unknown[];
  if (!orders.every((value) => {
    const order = object(value);
    return !!order && typeof order['id'] === 'string' && typeof order['connection_id'] === 'string'
      && object(order['source_fields']) !== null && object(order['field_availability']) !== null;
  })) return null;
  return saved as unknown as SupportAnalysisEvidence;
}

/** A failed collection can resume after the last fully collected IXC subject. */
export function reusableSupportCheckpoint(value: unknown): SupportAnalysisCollectionCheckpoint | null {
  const saved = object(value);
  if (!saved || saved['schema_version'] !== 'newnet-ixc-support-checkpoint/2'
    || typeof saved['scope_signature'] !== 'string'
    || !Array.isArray(saved['subject_keys'])
    || !Array.isArray(saved['processed_subject_keys'])
    || !Array.isArray(saved['raw_orders'])
    || !Number.isFinite(saved['queried_rows'])
    || !Number.isFinite(saved['deduplicated_rows'])
    || !Number.isFinite(saved['discarded_nonfinal_status_rows'])) return null;
  const validStrings = (values: unknown[]) => values.every((value) => typeof value === 'string');
  if (!validStrings(saved['subject_keys'] as unknown[]) || !validStrings(saved['processed_subject_keys'] as unknown[])) return null;
  const subjectKeys = new Set(saved['subject_keys'] as string[]);
  if ((saved['processed_subject_keys'] as string[]).some((key) => !subjectKeys.has(key))) return null;
  const rawOrders = saved['raw_orders'] as unknown[];
  if (!rawOrders.every((value) => {
    const item = object(value);
    const order = item ? object(item['order']) : null;
    return !!item && typeof item['connection_id'] === 'string' && typeof item['connection_name'] === 'string'
      && typeof item['subject_name'] === 'string' && !!order && typeof order['id'] === 'string'
      && typeof order['id_assunto'] === 'string' && object(order['source_fields']) !== null;
  })) return null;
  return saved as unknown as SupportAnalysisCollectionCheckpoint;
}

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
