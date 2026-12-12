// ─────────────────────────────────────────────────────────────────
// IMPLEMENTAÇÃO SHADCN SOB ALIAS LEGADO (@ui) — ver primitives.jsx.
// DÉBITO: mover pra src/components/ui/ e trocar alias.
// ─────────────────────────────────────────────────────────────────
import React from 'react';
import { motion } from 'motion/react';
import { DSIcon } from './icon';
import { Button } from './primitives';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetFooter,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

/* ---------- Modal ----------
   API legado: <Modal open onClose title maxWidth footer>...</Modal>.
   Shadcn Dialog usa open+onOpenChange + composição com DialogContent etc. */
export function Modal({ open, onClose, title, maxWidth = 560, children, footer, className, style }) {
  return (
    <Dialog open={!!open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent
        className={cn('max-h-[90vh] p-0 flex flex-col gap-0', className)}
        style={{ maxWidth, ...style }}
      >
        {title && (
          <DialogHeader className="px-5 py-4 border-b border-border space-y-0">
            <DialogTitle className="text-base">{title}</DialogTitle>
          </DialogHeader>
        )}
        <div className="p-5 overflow-auto min-h-0 flex-1">{children}</div>
        {footer && (
          <DialogFooter className="px-5 py-3.5 border-t border-border gap-2.5">
            {footer}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Drawer ----------
   API legado: <Drawer open onClose title side="left|right" width footer>. */
export function Drawer({ open, onClose, title, side = 'right', width = 420, children, footer, className, style }) {
  return (
    <Sheet open={!!open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <SheetContent
        side={side}
        className={cn('p-0 flex flex-col gap-0 w-full sm:max-w-none', className)}
        style={{ maxWidth: width, ...style }}
      >
        {title && (
          <SheetHeader className="px-5 py-4 border-b border-border space-y-0">
            <SheetTitle className="text-base">{title}</SheetTitle>
          </SheetHeader>
        )}
        <div className="p-5 overflow-auto flex-1 min-h-0">{children}</div>
        {footer && (
          <SheetFooter className="px-5 py-3.5 border-t border-border gap-2.5">
            {footer}
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* ---------- ConfirmDialog ----------
   Usa shadcn AlertDialog (próprio pra ação crítica — mais semântico). */
export function ConfirmDialog({
  open, onClose, onCancel, onConfirm,
  title = 'Confirmar', message, description,
  confirmLabel, confirmText, cancelLabel = 'Cancelar',
  tone, danger, loading,
}) {
  const close = onClose || onCancel;
  const isDanger = danger || tone === 'danger';
  const body = description || message;
  return (
    <AlertDialog open={!!open} onOpenChange={(o) => { if (!o) close?.(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {body && (typeof body === 'string'
            ? <AlertDialogDescription>{body}</AlertDialogDescription>
            : <div className="text-sm text-muted-foreground">{body}</div>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={close}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className={cn(isDanger && 'bg-destructive text-destructive-foreground hover:bg-destructive/90')}
            disabled={loading}
          >
            {confirmLabel || confirmText || 'Confirmar'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ---------- Tabs ----------
   NÃO usamos shadcn Tabs (Radix) aqui porque as páginas consomem a API legada
   `<Tabs items=[{id,label}] value onChange />` como barra horizontal, não com
   TabsContent pareado. Mantemos a implementação enxuta (é só uma barra). */
function tabKey(it) { return it.value ?? it.id ?? it.key; }

export function Tabs({ items = [], value, onChange, className, style }) {
  return (
    <div role="tablist"
      className={cn('flex gap-1 border-b border-border overflow-x-auto', className)}
      style={style}>
      {items.map((it) => {
        const k = tabKey(it);
        const active = k === value;
        return (
          <button
            key={k}
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(k)}
            className={cn(
              'relative border-0 bg-transparent px-3.5 py-2.5 text-sm whitespace-nowrap cursor-pointer transition-colors',
              active ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground hover:text-foreground'
            )}
          >
            {it.icon && <span className="mr-1.5"><DSIcon name={it.icon} size="sm" animate={false} /></span>}
            {it.label}
            {active && (
              <motion.span
                layoutId="tab-underline"
                className="absolute left-2 right-2 -bottom-px h-0.5 rounded bg-primary"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- SegmentedControl ---------- */
export function SegmentedControl({ options = [], value, onChange, className, style }) {
  return (
    <div
      className={cn('inline-flex p-0.5 gap-0.5 rounded-xl border border-border bg-muted', className)}
      style={style}
    >
      {options.map((op) => {
        const k = op.value ?? op;
        const label = op.label ?? op;
        const active = k === value;
        return (
          <button
            key={k}
            onClick={() => onChange?.(k)}
            className={cn(
              'relative border-0 bg-transparent px-3.5 py-1.5 rounded-lg text-sm font-semibold cursor-pointer',
              active ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {active && (
              <motion.span
                layoutId="seg-active"
                className="absolute inset-0 rounded-lg bg-primary z-0"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              />
            )}
            <span className="relative z-10">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
