// ─── Conversão grafo ↔ lista vertical ────────────────────────

export function graphToSteps(rawGraph) {
  const graph = rawGraph || { nodes: [], edges: [] };
  const nodes = Array.isArray(graph.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph.edges) ? graph.edges : [];
  if (!nodes.length) return [];

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const hasIncoming = new Set(edges.map((e) => e.to));
  const start =
    nodes.find((n) => String(n.type || '').startsWith('TRIGGER_')) ||
    nodes.find((n) => !hasIncoming.has(n.id)) ||
    nodes[0];

  const ordered = [];
  const seen = new Set();
  let current = start;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    const edge = edges.find((e) => e.from === current.id);
    ordered.push({ ...current, next_when: edge?.when || '' });
    current = edge ? byId.get(edge.to) : null;
  }
  // Nós fora da cadeia principal (grafos vindos do import) entram no fim.
  for (const n of nodes) {
    if (!seen.has(n.id)) ordered.push({ ...n, next_when: '' });
  }
  return ordered;
}

export function stepsToGraph(steps) {
  return {
    nodes: steps.map(({ next_when, ...node }) => node),
    edges: steps.slice(0, -1).map((step, i) => ({
      from: step.id,
      to: steps[i + 1].id,
      ...(step.next_when ? { when: step.next_when } : {}),
    })),
  };
}

export function normalizeTrigger(raw) {
  const t = raw || {};
  return { type: t.type || 'manual', event: t.event, schedule: t.schedule };
}

export function edgeOptionsFor(definition) {
  const outputs = definition?.outputs || ['success', 'error'];
  const LABELS = {
    success: 'der certo',
    error: 'der erro',
    true: 'a condição for verdadeira',
    false: 'a condição for falsa',
  };
  const opts = [{ value: '', label: 'der certo (padrão)' }];
  for (const o of outputs) {
    if (o === 'success') continue;
    opts.push({ value: o, label: LABELS[o] || o });
  }
  return opts;
}

export function normalizeWhen(when, definition) {
  const valid = new Set(['', ...(definition?.outputs || [])]);
  return valid.has(when) ? when : '';
}
