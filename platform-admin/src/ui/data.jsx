import React from 'react';
import { DSIcon } from './icon';
import { EmptyState, Spinner } from './primitives';

// Dados: DataTable, Timeline, Pagination. API compatível com o DS.

/* ---------- DataTable ----------
   columns: [{ key, header, render?(row), align?, width? }]
   rows, getRowId, onRowClick?, renderDetail?(row), loading?, empty? */
export function DataTable({ columns = [], rows = [], getRowId = (_, i) => i, onRowClick, renderDetail, loading, empty, expandedId, style }) {
  if (loading) return <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><Spinner /></div>;
  if (!rows.length) return empty || <EmptyState icon="list" title="Nada por aqui" description="Nenhum registro para mostrar." />;
  return (
    <div style={{ overflowX: 'auto', ...style }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={c.key ?? i} style={{ textAlign: c.align || 'left', padding: '10px 12px', color: 'var(--su-text-muted)', fontWeight: 600, fontSize: 12, borderBottom: '1px solid var(--su-border-default)', whiteSpace: 'nowrap' }}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => {
            const id = getRowId(row, ri);
            return (
              <React.Fragment key={id}>
                <tr onClick={onRowClick ? () => onRowClick(row) : undefined}
                  style={{ cursor: onRowClick ? 'pointer' : 'default', transition: 'background .1s' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--su-surface-hover)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                  {columns.map((c, ci) => (
                    <td key={c.key ?? ci} style={{ textAlign: c.align || 'left', padding: '11px 12px', color: 'var(--su-text-primary)', borderBottom: '1px solid var(--su-border-subtle)', verticalAlign: 'middle' }}>
                      {c.render ? c.render(row) : row[c.key]}
                    </td>
                  ))}
                </tr>
                {renderDetail && expandedId === id && (
                  <tr>
                    <td colSpan={columns.length} style={{ padding: 0, background: 'var(--su-surface-sunken)', borderLeft: '2px solid var(--su-action)' }}>
                      <div style={{ padding: 16 }}>{renderDetail(row)}</div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Timeline ----------
   items: [{ title, description?, time?, icon?, tone? }] | children */
const DOT = { info: 'var(--su-action)', success: 'var(--su-success-fg)', warning: 'var(--su-warning-fg)', danger: 'var(--su-danger-fg)', neutral: 'var(--su-text-muted)' };
export function Timeline({ items = [], children, style }) {
  if (children) return <div style={{ ...style }}>{children}</div>;
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', ...style }}>
      {items.map((it, i) => (
        <li key={i} style={{ display: 'flex', gap: 12, paddingBottom: i === items.length - 1 ? 0 : 16, position: 'relative' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <span style={{ width: 12, height: 12, borderRadius: '50%', background: DOT[it.tone] || DOT.neutral, border: '2px solid var(--su-surface-base)', flex: '0 0 auto', marginTop: 2 }} />
            {i !== items.length - 1 && <span style={{ width: 1, flex: 1, background: 'var(--su-border-default)', marginTop: 2 }} />}
          </div>
          <div style={{ flex: 1, minWidth: 0, paddingBottom: 2 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--su-text-primary)' }}>{it.title}</span>
              {it.time && <span style={{ fontSize: 12, color: 'var(--su-text-muted)', whiteSpace: 'nowrap' }}>{it.time}</span>}
            </div>
            {it.description && <div style={{ fontSize: 13, color: 'var(--su-text-secondary)', marginTop: 2 }}>{it.description}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Pagination ---------- */
export function Pagination({ page = 1, pageCount = 1, onPage, style }) {
  if (pageCount <= 1) return null;
  const go = (p) => onPage?.(Math.min(Math.max(1, p), pageCount));
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, ...style }}>
      <button onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Anterior"
        style={{ background: 'none', border: '1px solid var(--su-border-default)', borderRadius: 8, padding: 6, color: 'var(--su-text-secondary)', cursor: page <= 1 ? 'not-allowed' : 'pointer', opacity: page <= 1 ? 0.5 : 1, lineHeight: 0 }}>
        <DSIcon name="chevron-left" size="sm" animate={false} />
      </button>
      <span style={{ fontSize: 13, color: 'var(--su-text-secondary)' }}>{page} / {pageCount}</span>
      <button onClick={() => go(page + 1)} disabled={page >= pageCount} aria-label="Próxima"
        style={{ background: 'none', border: '1px solid var(--su-border-default)', borderRadius: 8, padding: 6, color: 'var(--su-text-secondary)', cursor: page >= pageCount ? 'not-allowed' : 'pointer', opacity: page >= pageCount ? 0.5 : 1, lineHeight: 0 }}>
        <DSIcon name="chevron-right" size="sm" animate={false} />
      </button>
    </div>
  );
}
