import React from 'react';
import { DSIcon } from '@/components/ds';

// Trilho do painel recolhido — clique para abrir de volta.
// `icon` é o NOME do glifo no catálogo do DS (string), não um componente. Passar
// componente obrigava o consumidor a importar ícone de outra biblioteca só pra
// ter algo pra passar — e foi por aí que duas famílias de desenho entraram no
// canvas (corrigido na adoção do DS v1.2.41).
export default function CollapsedRail({ side, icon, label, onExpand }) {
  return (
    <button
      type="button"
      onClick={onExpand}
      title={`Abrir ${label.toLowerCase()}`}
      aria-label={`Abrir ${label.toLowerCase()}`}
      style={{
        width: 34,
        background: 'hsl(var(--card))',
        [side === 'left' ? 'borderRight' : 'borderLeft']: '1px solid hsl(var(--border))',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        paddingTop: 10,
        cursor: 'pointer',
        color: 'hsl(var(--muted-foreground))',
        border: 'none',
        font: 'inherit',
      }}
    >
      <DSIcon name={icon} size="sm" />
      <span style={{ writingMode: 'vertical-rl', fontSize: 10, textTransform: 'uppercase', letterSpacing: '.08em' }}>
        {label}
      </span>
    </button>
  );
}
