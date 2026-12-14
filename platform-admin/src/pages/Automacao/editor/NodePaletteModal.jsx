import React, { useMemo } from 'react';
import { EmptyState, Modal } from '@/components/ds';
import { NODE_CATEGORY_ORDER } from '../automation.constants';

// Escolher o tipo do passo: leitura + escolha, sem campo → Modal.
export default function NodePaletteModal({ open, onClose, catalog, onPick }) {
  const grouped = useMemo(() => {
    const map = new Map();
    for (const def of catalog) {
      if (!map.has(def.category)) map.set(def.category, []);
      map.get(def.category).push(def);
    }
    return [...map.entries()].sort((a, b) => NODE_CATEGORY_ORDER.indexOf(a[0]) - NODE_CATEGORY_ORDER.indexOf(b[0]));
  }, [catalog]);

  return (
    <Modal open={open} onClose={onClose} title="O que este passo deve fazer?" maxWidth={760}>
      <div className="space-y-4">
        {grouped.map(([category, defs]) => (
          <div key={category}>
            <p
              style={{
                fontSize: 10,
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '.06em',
                margin: '0 0 6px',
                color: 'hsl(var(--muted-foreground))',
              }}
            >
              {category}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {defs.map((def) => (
                <button
                  key={def.type}
                  type="button"
                  className="text-left"
                  style={{
                    borderRadius: 8,
                    padding: 12,
                    minHeight: 44,
                    cursor: 'pointer',
                    border: '1px solid hsl(var(--border))',
                    background: 'transparent',
                    font: 'inherit',
                  }}
                  onClick={() => onPick(def)}
                >
                  <p style={{ fontSize: 14, fontWeight: 500, margin: 0, color: 'hsl(var(--foreground))' }}>
                    {def.label}
                  </p>
                  <p style={{ fontSize: 11, margin: '2px 0 0', color: 'hsl(var(--muted-foreground))' }}>
                    {def.description}
                  </p>
                </button>
              ))}
            </div>
          </div>
        ))}
        {!grouped.length && (
          <EmptyState
            icon="settings"
            title="Nenhum passo disponível"
            description="O catálogo de passos não respondeu — recarregue a tela."
          />
        )}
      </div>
    </Modal>
  );
}
