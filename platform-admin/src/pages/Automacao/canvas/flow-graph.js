import { NODE_CATEGORY_ORDER } from '../automation.constants';

// ─── Conversão grafo JSON ↔ React Flow ───────────────────────
export function graphToFlow(rawGraph, defsByType) {
  const graph = rawGraph || { nodes: [], edges: [] };
  const nodes = Array.isArray(graph.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph.edges) ? graph.edges : [];

  const rfNodes = nodes.map((n, i) => {
    const pos = n.config?.__pos;
    return {
      id: n.id,
      type: 'studioNode',
      position: pos && typeof pos.x === 'number' ? pos : { x: 160, y: 80 + i * 110 },
      data: {
        name: n.name || defsByType[n.type]?.label || n.type,
        nodeType: n.type,
        config: stripPos(n.config),
        definition: defsByType[n.type] || {
          type: n.type,
          label: n.name || n.type,
          outputs: ['success'],
          kind: 'action',
        },
      },
    };
  });

  const rfEdges = edges.map((e, i) => ({
    id: e.id || `e_${e.from}_${e.to}_${i}`,
    source: e.from,
    target: e.to,
    // 'when' vira o handle de saída (success = handle padrão).
    sourceHandle: e.when || 'success',
    type: 'default',
  }));

  return { rfNodes, rfEdges };
}

export function flowToGraph(rfNodes, rfEdges) {
  return {
    nodes: rfNodes.map((n) => ({
      id: n.id,
      type: n.data.nodeType,
      name: n.data.name,
      config: { ...(n.data.config || {}), __pos: { x: Math.round(n.position.x), y: Math.round(n.position.y) } },
    })),
    edges: rfEdges.map((e) => ({
      from: e.source,
      to: e.target,
      ...(e.sourceHandle && e.sourceHandle !== 'success' ? { when: e.sourceHandle } : {}),
    })),
  };
}

function stripPos(config) {
  const { __pos, ...rest } = config || {};
  return rest;
}

export function normalizeTrigger(raw) {
  const t = raw || {};
  return { type: t.type || 'manual', event: t.event, schedule: t.schedule };
}

export function groupByCategory(catalog) {
  const map = new Map();
  for (const def of catalog) {
    if (!map.has(def.category)) map.set(def.category, []);
    map.get(def.category).push(def);
  }
  return [...map.entries()].sort((a, b) => NODE_CATEGORY_ORDER.indexOf(a[0]) - NODE_CATEGORY_ORDER.indexOf(b[0]));
}
