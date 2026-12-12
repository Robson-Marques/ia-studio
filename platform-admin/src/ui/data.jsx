// ─────────────────────────────────────────────────────────────────
// IMPLEMENTAÇÃO SHADCN SOB ALIAS LEGADO (@ui) — ver primitives.jsx.
// DÉBITO: mover pra src/components/ui/ e trocar alias.
// ─────────────────────────────────────────────────────────────────
import React from 'react';
import { DSIcon } from './icon';
import { EmptyState, Spinner } from './primitives';
import { Button } from './primitives';
import {
  Table as STable, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

/* ---------- DataTable ----------
   columns: [{ key, header, render?(row), align?, width? }]
   rows, getRowId, onRowClick?, renderDetail?(row), loading?, empty?, expandedId */
export function DataTable({
  columns = [], rows = [], getRowId = (_, i) => i,
  onRowClick, renderDetail, loading, empty, expandedId, className, style,
}) {
  if (loading) {
    return <div className="py-10 flex justify-center"><Spinner /></div>;
  }
  if (!rows.length) {
    return empty || <EmptyState icon="list" title="Nada por aqui" description="Nenhum registro para mostrar." />;
  }
  return (
    <div className={cn('overflow-x-auto', className)} style={style}>
      <STable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {columns.map((c, i) => (
              <TableHead
                key={c.key ?? i}
                className={cn('text-xs font-semibold uppercase', c.align === 'right' && 'text-right', c.align === 'center' && 'text-center')}
                style={c.width ? { width: c.width } : undefined}
              >
                {c.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, ri) => {
            const id = getRowId(row, ri);
            return (
              <React.Fragment key={id}>
                <TableRow
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(onRowClick && 'cursor-pointer')}
                >
                  {columns.map((c, ci) => (
                    <TableCell
                      key={c.key ?? ci}
                      className={cn(
                        'text-foreground py-3',
                        c.align === 'right' && 'text-right',
                        c.align === 'center' && 'text-center'
                      )}
                    >
                      {c.render ? c.render(row) : row[c.key]}
                    </TableCell>
                  ))}
                </TableRow>
                {renderDetail && expandedId === id && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={columns.length}
                      className="p-0 bg-popover border-l-2 border-l-primary"
                    >
                      <div className="p-4">{renderDetail(row)}</div>
                    </TableCell>
                  </TableRow>
                )}
              </React.Fragment>
            );
          })}
        </TableBody>
      </STable>
    </div>
  );
}

/* ---------- Timeline ----------
   items: [{ title, description?, time?, icon?, tone? }] | children */
const DOT_CLASS = {
  info:    'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger:  'bg-destructive',
  neutral: 'bg-muted-foreground',
};

export function Timeline({ items = [], children, className, style }) {
  if (children) return <div className={className} style={style}>{children}</div>;
  return (
    <ol className={cn('list-none m-0 p-0 flex flex-col', className)} style={style}>
      {items.map((it, i) => (
        <li
          key={i}
          className={cn('flex gap-3 relative', i === items.length - 1 ? 'pb-0' : 'pb-4')}
        >
          <div className="flex flex-col items-center">
            <span className={cn('h-3 w-3 rounded-full border-2 border-background shrink-0 mt-0.5', DOT_CLASS[it.tone] || DOT_CLASS.neutral)} />
            {i !== items.length - 1 && (
              <span className="w-px flex-1 bg-border mt-0.5" />
            )}
          </div>
          <div className="flex-1 min-w-0 pb-0.5">
            <div className="flex justify-between gap-2.5">
              <span className="text-sm font-medium text-foreground">{it.title}</span>
              {it.time && <span className="text-xs text-muted-foreground whitespace-nowrap">{it.time}</span>}
            </div>
            {it.description && (
              <div className="text-xs text-muted-foreground mt-0.5">{it.description}</div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Pagination ---------- */
export function Pagination({ page = 1, pageCount = 1, onPage, className, style }) {
  if (pageCount <= 1) return null;
  const go = (p) => onPage?.(Math.min(Math.max(1, p), pageCount));
  return (
    <div className={cn('inline-flex items-center gap-2', className)} style={style}>
      <Button
        variant="secondary"
        size="sm"
        icon="chevron-left"
        onClick={() => go(page - 1)}
        disabled={page <= 1}
        aria-label="Anterior"
        className="p-1.5 h-8 w-8"
      />
      <span className="text-xs text-muted-foreground">
        {page} / {pageCount}
      </span>
      <Button
        variant="secondary"
        size="sm"
        icon="chevron-right"
        onClick={() => go(page + 1)}
        disabled={page >= pageCount}
        aria-label="Próxima"
        className="p-1.5 h-8 w-8"
      />
    </div>
  );
}
