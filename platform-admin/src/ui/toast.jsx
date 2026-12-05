import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { DSIcon } from './icon';

// Sistema de toast do kit (substitui useToast/ToastProvider do DS).
// API: const toast = useToast(); toast.error|success|warn|info(msg, { duration }).
// Fica num viewport fixo no canto, em vidro, com animação de entrada/saída.

const ToastCtx = createContext(null);

const ICON = { error: 'alert-circle', success: 'check-circle', warning: 'alert-triangle', info: 'bell' };
const ACCENT = {
  error: 'var(--su-danger)',
  success: 'var(--su-success-fg)',
  warning: 'var(--su-warning-fg)',
  info: 'var(--su-action)',
};

function ToastViewport({ items, onClose }) {
  return (
    <div
      style={{ position: 'fixed', zIndex: 9999, top: 16, right: 16, display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 'min(92vw, 400px)', pointerEvents: 'none' }}
    >
      <AnimatePresence initial={false}>
        {items.map((t) => (
          <motion.div
            key={t.id}
            role="status"
            initial={{ opacity: 0, x: 24, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            style={{
              pointerEvents: 'auto',
              display: 'flex', alignItems: 'flex-start', gap: 10,
              padding: '12px 14px', borderRadius: 14,
              background: 'var(--su-surface-overlay)',
              /* sem backdrop-filter: toasts aparecem e somem; cada entrada estava
                 pagando o custo do blur sobre a imagem de fundo pra um elemento
                 pequeno e passageiro. Fundo opaco dá a mesma leitura. */
              border: '1px solid var(--su-border-default)',
              boxShadow: 'var(--su-elevation-overlay)',
              color: 'var(--su-text-primary)', fontSize: 13.5, lineHeight: 1.45,
              borderLeft: `3px solid ${ACCENT[t.type] || ACCENT.info}`,
            }}
          >
            <span style={{ color: ACCENT[t.type] || ACCENT.info, marginTop: 1 }}>
              <DSIcon name={ICON[t.type] || 'bell'} size="sm" animate={false} />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>{t.msg}</span>
            <button
              onClick={() => onClose(t.id)}
              aria-label="Fechar"
              style={{ background: 'none', border: 0, color: 'var(--su-text-muted)', cursor: 'pointer', padding: 0, lineHeight: 0, marginTop: 1 }}
            >
              <DSIcon name="close" size="sm" animate={false} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const idRef = useRef(0);

  const dismiss = useCallback((id) => setItems((l) => l.filter((x) => x.id !== id)), []);

  const push = useCallback((type, msg, opts = {}) => {
    const id = ++idRef.current;
    setItems((l) => [...l, { id, type, msg }]);
    const dur = opts.duration ?? (type === 'error' ? 6000 : 4000);
    if (dur) setTimeout(() => dismiss(id), dur);
    return id;
  }, [dismiss]);

  const api = {
    error: (m, o) => push('error', m, o),
    success: (m, o) => push('success', m, o),
    warn: (m, o) => push('warning', m, o),
    warning: (m, o) => push('warning', m, o),
    info: (m, o) => push('info', m, o),
    show: (m, o) => push('info', m, o),
    dismiss,
  };

  return (
    <ToastCtx.Provider value={api}>
      {children}
      <ToastViewport items={items} onClose={dismiss} />
    </ToastCtx.Provider>
  );
}

// Fallback silencioso se usado fora do provider (não quebra a tela).
const noop = () => undefined;
const FALLBACK = { error: noop, success: noop, warn: noop, warning: noop, info: noop, show: noop, dismiss: noop };

export function useToast() {
  return useContext(ToastCtx) || FALLBACK;
}
