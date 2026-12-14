import React from 'react';
import { Handle, Position } from '@xyflow/react';

// Nó do React Flow: mantém os handles de saída e usa a definição do catálogo
// para mostrar nome, categoria e descrição do passo.
// Rótulos amigáveis das saídas (handles) — o id do handle = nome do output.
const OUTPUT_LABELS = {
  success: '', // saída padrão não precisa de rótulo
  error: 'erro',
  true: 'verdadeiro',
  false: 'falso',
};

const outputLabel = (out) => (out in OUTPUT_LABELS ? OUTPUT_LABELS[out] : out);

// ─── Nó custom ───────────────────────────────────────────────
export function StudioNode({ data, selected }) {
  const def = data.definition;
  const outputs = def?.outputs?.length ? def.outputs : ['success'];
  const isTrigger = def?.kind === 'trigger';
  const category = def?.category;
  return (
    <div
      style={{
        minWidth: 150,
        maxWidth: 230,
        borderRadius: 10,
        padding: '8px 12px',
        background: 'hsl(var(--card))',
        color: 'hsl(var(--foreground))',
        border: `2px solid ${selected ? 'hsl(var(--primary))' : 'hsl(var(--border))'}`,
        fontSize: 12,
        boxShadow: '0 1px 3px rgba(0,0,0,0.12)',
      }}
    >
      {!isTrigger && <Handle type="target" position={Position.Left} style={{ background: 'hsl(var(--border))' }} />}
      {category && (
        <div
          style={{
            fontSize: 9,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.4,
            color: 'hsl(var(--muted-foreground))',
          }}
        >
          {category}
        </div>
      )}
      <div style={{ fontWeight: 700, fontSize: 12, color: 'hsl(var(--foreground))' }} className="truncate">
        {data.name || def?.label || 'Passo'}
      </div>
      {/* Descrição amigável em vez do tipo técnico cru (ex.: era "AGENT"). */}
      {def?.description && (
        <div style={{ color: 'hsl(var(--muted-foreground))', fontSize: 10, lineHeight: 1.25 }} className="line-clamp-2">
          {def.description}
        </div>
      )}
      {outputs.map((out, i) => (
        <Handle
          key={out}
          type="source"
          id={out}
          position={Position.Right}
          style={{
            background: out === 'error' ? 'hsl(var(--destructive))' : 'hsl(var(--border))',
            top: `${((i + 1) * 100) / (outputs.length + 1)}%`,
          }}
        />
      ))}
      {outputs.some((o) => outputLabel(o)) && (
        <div
          style={{
            position: 'absolute',
            right: -4,
            top: 0,
            bottom: 0,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-around',
            pointerEvents: 'none',
          }}
        >
          {outputs.map((o) => (
            <span
              key={o}
              style={{
                fontSize: 8,
                color: o === 'error' ? 'hsl(var(--destructive))' : 'hsl(var(--muted-foreground))',
                transform: 'translateX(100%)',
                paddingLeft: 6,
                whiteSpace: 'nowrap',
              }}
            >
              {outputLabel(o)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export const NODE_TYPES = { studioNode: StudioNode };
