import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DSIcon } from './icon';
import { Button } from './primitives';

// Overlays do kit (Modal, Drawer, ConfirmDialog, Tabs, SegmentedControl).
// API compatível com o DS. Vidro + animação motion.

function useEsc(open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}

// Backdrop e painel SEM backdrop-filter pesado. O backdrop ganhou opacidade
// maior pra compensar a falta do blur (continua escurecendo o fundo), e o painel
// usa fundo opaco — ele é a camada mais importante do modal e o "aparecendo
// devagarzinho" vinha principalmente do blur(18) animado em cima da imagem de
// fundo. Agora a entrada é instantânea.
const backdrop = {
  position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(3,5,10,.72)',
  display: 'flex', padding: 16,
};
const panel = {
  background: 'var(--su-surface-overlay)',
  border: '1px solid var(--su-border-default)', borderRadius: 18,
  boxShadow: 'var(--su-elevation-modal)', color: 'var(--su-text-primary)',
  display: 'flex', flexDirection: 'column', minHeight: 0,
};

function Header({ title, onClose }) {
  if (!title && !onClose) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 20px', borderBottom: '1px solid var(--su-border-subtle)' }}>
      <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{title}</h3>
      {onClose && (
        <button onClick={onClose} aria-label="Fechar" style={{ background: 'none', border: 0, color: 'var(--su-text-muted)', cursor: 'pointer', lineHeight: 0 }}>
          <DSIcon name="close" size="md" animate={false} />
        </button>
      )}
    </div>
  );
}

export function Modal({ open, onClose, title, maxWidth = 560, children, footer, style }) {
  useEsc(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div style={{ ...backdrop, alignItems: 'center', justifyContent: 'center' }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            style={{ ...panel, width: '100%', maxWidth, maxHeight: '90vh', ...style }}
            role="dialog" aria-modal="true">
            <Header title={title} onClose={onClose} />
            <div style={{ padding: 20, overflow: 'auto', minHeight: 0 }}>{children}</div>
            {footer && <div style={{ padding: '14px 20px', borderTop: '1px solid var(--su-border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({ open, onClose, title, side = 'right', width = 420, children, footer }) {
  useEsc(open, onClose);
  const fromX = side === 'left' ? -width : width;
  return (
    <AnimatePresence>
      {open && (
        <motion.div style={{ ...backdrop, justifyContent: side === 'left' ? 'flex-start' : 'flex-end', padding: 0 }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
          <motion.div
            initial={{ x: fromX }} animate={{ x: 0 }} exit={{ x: fromX }}
            transition={{ type: 'spring', stiffness: 340, damping: 34 }}
            style={{ ...panel, width: '100%', maxWidth: width, height: '100%', borderRadius: 0 }}
            role="dialog" aria-modal="true">
            <Header title={title} onClose={onClose} />
            <div style={{ padding: 20, overflow: 'auto', flex: 1, minHeight: 0 }}>{children}</div>
            {footer && <div style={{ padding: '14px 20px', borderTop: '1px solid var(--su-border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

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
    <Modal
      open={open} onClose={close} title={title} maxWidth={440}
      footer={<>
        <Button variant="ghost" onClick={close}>{cancelLabel}</Button>
        <Button variant={isDanger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
          {confirmLabel || confirmText || 'Confirmar'}
        </Button>
      </>}
    >
      {typeof body === 'string' ? <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: 'var(--su-text-secondary)' }}>{body}</p> : body}
    </Modal>
  );
}

/* ---------- Tabs ---------- */
function tabKey(it) { return it.value ?? it.id ?? it.key; }
export function Tabs({ items = [], value, onChange, style }) {
  return (
    <div role="tablist" className="su-noscrollbar" style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--su-border-subtle)', overflowX: 'auto', ...style }}>
      {items.map((it) => {
        const k = tabKey(it);
        const active = k === value;
        return (
          <button key={k} role="tab" aria-selected={active} onClick={() => onChange?.(k)}
            style={{ position: 'relative', background: 'none', border: 0, padding: '10px 14px', fontSize: 14, fontWeight: active ? 600 : 500, color: active ? 'var(--su-text-primary)' : 'var(--su-text-secondary)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
            {it.icon && <span style={{ marginRight: 6 }}><DSIcon name={it.icon} size="sm" animate={false} /></span>}
            {it.label}
            {active && <motion.span layoutId="tab-underline" style={{ position: 'absolute', left: 8, right: 8, bottom: -1, height: 2, borderRadius: 2, background: 'var(--su-action)' }} />}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- SegmentedControl ---------- */
export function SegmentedControl({ options = [], value, onChange, style }) {
  return (
    <div style={{ display: 'inline-flex', padding: 3, gap: 2, borderRadius: 12, background: 'var(--su-surface-subtle)', border: '1px solid var(--su-border-default)', ...style }}>
      {options.map((op) => {
        const k = op.value ?? op;
        const label = op.label ?? op;
        const active = k === value;
        return (
          <button key={k} onClick={() => onChange?.(k)}
            style={{ position: 'relative', border: 0, background: 'transparent', padding: '6px 14px', borderRadius: 9, fontSize: 13, fontWeight: 600, color: active ? '#fff' : 'var(--su-text-secondary)', cursor: 'pointer' }}>
            {active && <motion.span layoutId="seg-active" style={{ position: 'absolute', inset: 0, borderRadius: 9, background: 'var(--su-action)', zIndex: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }} />}
            <span style={{ position: 'relative', zIndex: 1 }}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
