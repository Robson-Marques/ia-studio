import React, { useState } from 'react';
import { motion } from 'motion/react';
import { LiquiGlass } from '@liqui-design/glass';
import { DSIcon } from './icon';
import { useToast } from './toast';

// Átomos do kit (substituem Button/Badge/Spinner/Card/EmptyState/IconButton/
// CopyButton/Avatar/Banner/DescriptionList do Studio UX). API compatível;
// estilo Liquid Glass por tokens --su-*.

/* ---------- Button ---------- */
const BTN_SIZE = {
  sm: { height: 32, padding: '0 12px', fontSize: 13 },
  md: { height: 38, padding: '0 16px', fontSize: 14 },
  lg: { height: 44, padding: '0 20px', fontSize: 15 },
};
function btnVariant(variant) {
  switch (variant) {
    case 'primary':
      return { color: '#fff', background: 'linear-gradient(135deg, var(--su-action), var(--su-action-strong, var(--su-action)))', border: '1px solid rgba(255,255,255,.18)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.35), 0 14px 28px -16px color-mix(in srgb, var(--su-action) 75%, transparent)' };
    case 'danger':
      return { color: '#fff', background: 'var(--su-danger)', border: '1px solid transparent' };
    case 'ghost':
      return { color: 'var(--su-text-primary)', background: 'transparent', border: '1px solid transparent' };
    case 'secondary':
    default:
      return { color: 'var(--su-text-primary)', background: 'var(--su-surface-raised)', border: '1px solid var(--su-border-default)', WebkitBackdropFilter: 'blur(10px)', backdropFilter: 'blur(10px)' };
  }
}
export function Button({ variant = 'secondary', size = 'md', loading = false, block = false, icon, iconRight, disabled, children, style, type = 'button', ...rest }) {
  const sz = BTN_SIZE[size] || BTN_SIZE.md;
  return (
    <motion.button
      type={type}
      disabled={disabled || loading}
      whileTap={disabled || loading ? undefined : { scale: 0.97 }}
      style={{
        display: block ? 'flex' : 'inline-flex', width: block ? '100%' : undefined,
        alignItems: 'center', justifyContent: 'center', gap: 8,
        borderRadius: 12, fontWeight: 600, cursor: disabled || loading ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.55 : 1, whiteSpace: 'nowrap',
        ...sz, ...btnVariant(variant), ...style,
      }}
      {...rest}
    >
      {loading ? <Spinner size="sm" inline /> : (icon && <DSIcon name={icon} size="sm" animate={false} />)}
      {children}
      {iconRight && <DSIcon name={iconRight} size="sm" animate={false} />}
    </motion.button>
  );
}

export function IconButton({ icon, size = 'md', variant = 'ghost', label, style, ...rest }) {
  const d = size === 'sm' ? 32 : size === 'lg' ? 44 : 38;
  return (
    <Button variant={variant} aria-label={label} style={{ width: d, height: d, padding: 0, ...style }} {...rest}>
      <DSIcon name={icon} size={size === 'sm' ? 'sm' : 'md'} animate={false} />
    </Button>
  );
}

/* ---------- Spinner ---------- */
export function Spinner({ size = 'md', inline = false }) {
  const d = size === 'sm' ? 16 : size === 'lg' ? 28 : 20;
  return (
    <motion.span
      aria-label="Carregando"
      animate={{ rotate: 360 }}
      transition={{ repeat: Infinity, ease: 'linear', duration: 0.8 }}
      style={{
        display: inline ? 'inline-block' : 'block', width: d, height: d,
        border: '2px solid rgba(255, 255, 255, 0.18)', borderTopColor: 'var(--su-loading, var(--su-action))',
        borderRadius: '50%',
      }}
    />
  );
}

/* ---------- Badge ---------- */
const TONE = {
  neutral: { bg: 'var(--su-surface-raised)', fg: 'var(--su-text-secondary)', bd: 'var(--su-border-default)' },
  info: { bg: 'var(--su-info-bg)', fg: 'var(--su-info-fg)', bd: 'transparent' },
  success: { bg: 'var(--su-success-bg)', fg: 'var(--su-success-fg)', bd: 'transparent' },
  warning: { bg: 'var(--su-warning-bg)', fg: 'var(--su-warning-fg)', bd: 'transparent' },
  danger: { bg: 'var(--su-danger-bg)', fg: 'var(--su-danger-fg)', bd: 'transparent' },
};
export function Badge({ tone = 'neutral', children, style, ...rest }) {
  const t = TONE[tone] || TONE.neutral;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 999, fontSize: 11.5, fontWeight: 600, background: t.bg, color: t.fg, border: `1px solid ${t.bd}`, ...style }} {...rest}>
      {children}
    </span>
  );
}

/* ---------- Card (superfície LiquiGlass real) ---------- */
export function Card({ children, className = '', style, radius = 16, elevated = true, refraction = 70, bezel = 26, ...rest }) {
  return (
    <LiquiGlass
      elevated={elevated}
      radius={radius}
      refraction={refraction}
      bezel={bezel}
      className={`su-card ${className}`}
      contentClassName="su-card__content"
      style={{ padding: '16px 18px', ...style }}
      {...rest}
    >
      {children}
    </LiquiGlass>
  );
}

/* ---------- EmptyState ---------- */
export function EmptyState({ icon = 'inbox', title, description, action, style }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10, padding: '40px 16px', color: 'var(--su-text-muted)', ...style }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 52, height: 52, borderRadius: 16, background: 'var(--su-surface-raised)', border: '1px solid var(--su-border-default)', color: 'var(--su-text-secondary)' }}>
        <DSIcon name={icon} size="lg" animate={false} />
      </span>
      {title && <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--su-text-primary)' }}>{title}</div>}
      {description && <div style={{ fontSize: 13, maxWidth: 420 }}>{description}</div>}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}

/* ---------- Banner ---------- */
export function Banner({ tone = 'info', title, children, icon, style }) {
  const t = TONE[tone] || TONE.info;
  return (
    <div style={{ display: 'flex', gap: 10, padding: '12px 14px', borderRadius: 12, background: t.bg, color: t.fg, border: `1px solid ${t.bd === 'transparent' ? 'var(--su-border-subtle)' : t.bd}`, fontSize: 13.5, ...style }}>
      <span style={{ marginTop: 1 }}><DSIcon name={icon || (tone === 'danger' ? 'alert-circle' : tone === 'warning' ? 'alert-triangle' : 'bell')} size="sm" animate={false} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        {title && <div style={{ fontWeight: 600, marginBottom: children ? 2 : 0 }}>{title}</div>}
        {children}
      </div>
    </div>
  );
}

/* ---------- Avatar ---------- */
const AVATAR_SIZES = { sm: 28, md: 36, lg: 48 };
export function Avatar({ name = '', initials: initialsProp, src, size = 36, style }) {
  // Tolerante: size pode vir número, token ("sm"/"md"/"lg"), string ("40"/"40px")
  // ou algo inválido — coage pra número com fallback para não gerar NaN (warning do React).
  const px = typeof size === 'number' && Number.isFinite(size) ? size : (AVATAR_SIZES[size] || parseFloat(size) || 36);
  // Aceita `initials` direto (callers de WhatsApp passam) ou deriva do `name`.
  const initials = initialsProp || name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: px, height: px, borderRadius: '50%', overflow: 'hidden', background: 'linear-gradient(145deg, var(--su-action), var(--su-action-strong, var(--su-action)))', color: '#fff', fontSize: px * 0.4, fontWeight: 600, boxShadow: 'inset 0 1px 0 rgba(255,255,255,.4)', ...style }}>
      {src ? <img src={src} alt={name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (initials || '?')}
    </span>
  );
}

/* ---------- CopyButton ---------- */
export function CopyButton({ value, label = 'Copiar', size = 'sm', variant = 'ghost', ...rest }) {
  const toast = useToast();
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(value ?? ''));
      setDone(true); toast.success('Copiado.'); setTimeout(() => setDone(false), 1500);
    } catch { toast.error('Não consegui copiar.'); }
  }
  return (
    <Button variant={variant} size={size} icon={done ? 'check' : 'copy'} onClick={copy} {...rest}>
      {label}
    </Button>
  );
}

/* ---------- StatCard ---------- */
export function StatCard({ label, value, sub, icon, hue, loading, style }) {
  return (
    <Card style={{ display: 'flex', flexDirection: 'column', gap: 6, ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 12.5, color: 'var(--su-text-muted)' }}>{label}</span>
        {icon && <span style={{ color: 'var(--su-action)' }}>{typeof icon === 'string' ? <DSIcon name={icon} size="sm" animate={false} /> : icon}</span>}
      </div>
      <div style={{ fontSize: 26, fontWeight: 600, color: 'var(--su-text-primary)' }}>{loading ? '—' : value}</div>
      {sub && <div style={{ fontSize: 12, color: 'var(--su-text-muted)' }}>{sub}</div>}
    </Card>
  );
}

/* ---------- DescriptionList ---------- */
export function DescriptionList({ items = [], children, style }) {
  if (children) return <dl style={{ display: 'grid', gap: 10, ...style }}>{children}</dl>;
  return (
    <dl style={{ display: 'grid', gap: 10, ...style }}>
      {items.map((it, i) => (
        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, fontSize: 13.5, borderBottom: '1px solid var(--su-border-subtle)', paddingBottom: 8 }}>
          <dt style={{ color: 'var(--su-text-muted)' }}>{it.label}</dt>
          <dd style={{ color: 'var(--su-text-primary)', textAlign: 'right', margin: 0 }}>{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
