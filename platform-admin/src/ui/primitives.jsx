// ─────────────────────────────────────────────────────────────────
// IMPLEMENTAÇÃO SHADCN SOB ALIAS LEGADO (@ui)
// -----------------------------------------------------------------
// Este arquivo vive em `src/ui/` porque o alias `@ui` ainda aponta aqui.
// Sob o capô, 100% das peças deste arquivo são wrappers em cima de shadcn
// primitives (@/components/ui/*) + Radix + CVA + Tailwind. Nada aqui usa
// mais o Studio UX descontinuado nem o LiquiGlass engine externo.
//
// DÉBITO FUTURO: mover este arquivo (e demais `src/ui/*.jsx`) pra
// `src/components/ui/` seguindo a convenção shadcn, trocar o alias no
// vite.config e refatorar os ~77 arquivos consumidores. Até lá, API
// pública IDÊNTICA à do Studio UI original foi preservada aqui para
// que nenhuma página precise mudar.
// ─────────────────────────────────────────────────────────────────
import React, { useState } from 'react';
import { DSIcon } from './icon';
import { Button as SButton, buttonVariants } from '@/components/ui/button';
import { Card as SCard, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar as SAvatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Badge as SBadge } from '@/components/ui/badge';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { toast as sonnerToast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { CountingNumber } from '@animate-ui/react/primitives/texts/counting-number';

/* ---------- Button ----------
   API legado: variant='primary'|'secondary'|'ghost'|'danger', size='sm'|'md'|'lg',
   loading, block, icon (string DSIcon), iconRight (string). */
const MAP_VARIANT = {
  primary: 'default',
  secondary: 'outline',
  ghost: 'ghost',
  danger: 'destructive',
};
const MAP_SIZE = { sm: 'sm', md: 'default', lg: 'lg' };

export function Button({
  variant = 'secondary', size = 'md', loading = false, block = false,
  icon, iconRight, disabled, children, className, style, type = 'button', ...rest
}) {
  const shadcnVariant = MAP_VARIANT[variant] || 'default';
  const shadcnSize = MAP_SIZE[size] || 'default';
  return (
    <SButton
      type={type}
      variant={shadcnVariant}
      size={shadcnSize}
      disabled={disabled || loading}
      className={cn(block && 'w-full', 'rounded-xl font-semibold whitespace-nowrap', className)}
      style={style}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" />
               : (icon && <DSIcon name={icon} size="sm" animate={false} />)}
      {children}
      {iconRight && <DSIcon name={iconRight} size="sm" animate={false} />}
    </SButton>
  );
}

export function IconButton({ icon, size = 'md', variant = 'ghost', label, className, style, ...rest }) {
  const d = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-10 w-10';
  const shadcnVariant = MAP_VARIANT[variant] || 'ghost';
  return (
    <SButton
      aria-label={label}
      variant={shadcnVariant}
      size="icon"
      className={cn(d, 'p-0 rounded-xl', className)}
      style={style}
      {...rest}
    >
      <DSIcon name={icon} size={size === 'sm' ? 'sm' : 'md'} animate={false} />
    </SButton>
  );
}

/* ---------- Spinner ---------- */
export function Spinner({ size = 'md', inline = false, className }) {
  const d = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';
  return (
    <Loader2
      aria-label="Carregando"
      className={cn(d, 'animate-spin text-primary', inline ? 'inline-block' : 'block', className)}
    />
  );
}

/* ---------- Badge ---------- */
const MAP_TONE = {
  neutral: 'secondary',
  info:    'info',
  success: 'success',
  warning: 'warning',
  danger:  'destructive',
};
export function Badge({ tone = 'neutral', children, className, style, ...rest }) {
  const v = MAP_TONE[tone] || 'secondary';
  return (
    <SBadge variant={v} className={cn('rounded-full', className)} style={style} {...rest}>
      {children}
    </SBadge>
  );
}

/* ---------- Card ----------
   Preserva a sensação de vidro via classe `.ap-glass` (definida em index.css)
   em vez do LiquiGlass engine externo (que foi abandonado). API aceita
   props legados (radius, elevated, refraction, bezel) mas apenas `radius`
   e className/style têm efeito visual no novo wrapper. */
export function Card({ children, className = '', style, radius = 16, elevated = true, refraction, bezel, ...rest }) {
  const r = typeof radius === 'number' ? `${radius}px` : radius;
  return (
    <div className={cn('ap-glass', className)} style={{ borderRadius: r, padding: '16px 18px', ...style }} {...rest}>
      {children}
    </div>
  );
}

/* ---------- EmptyState ---------- */
export function EmptyState({ icon = 'inbox', title, description, action, className, style }) {
  return (
    <div className={cn('flex flex-col items-center text-center gap-2.5 p-10 text-muted-foreground', className)} style={style}>
      <span className="inline-flex items-center justify-center w-13 h-13 rounded-2xl bg-card border border-border text-secondary-foreground p-3">
        <DSIcon name={icon} size="lg" animate={false} />
      </span>
      {title && <div className="text-base font-semibold text-foreground">{title}</div>}
      {description && <div className="text-sm max-w-md">{description}</div>}
      {action && <div className="mt-1.5">{action}</div>}
    </div>
  );
}

/* ---------- Banner ---------- */
const MAP_BANNER = {
  info:    { variant: 'info',        icon: 'bell' },
  success: { variant: 'success',     icon: 'check-circle' },
  warning: { variant: 'warning',     icon: 'alert-triangle' },
  danger:  { variant: 'destructive', icon: 'alert-circle' },
  neutral: { variant: 'default',     icon: 'bell' },
};
export function Banner({ tone = 'info', title, children, icon, className, style }) {
  const cfg = MAP_BANNER[tone] || MAP_BANNER.info;
  return (
    <Alert variant={cfg.variant} className={className} style={style}>
      <DSIcon name={icon || cfg.icon} size="sm" animate={false} />
      {title && <AlertTitle>{title}</AlertTitle>}
      {children && <AlertDescription>{children}</AlertDescription>}
    </Alert>
  );
}

/* ---------- Avatar ---------- */
const AVATAR_SIZES = { sm: 28, md: 36, lg: 48 };
export function Avatar({ name = '', initials: initialsProp, src, size = 36, className, style }) {
  const px = typeof size === 'number' && Number.isFinite(size) ? size : (AVATAR_SIZES[size] || parseFloat(size) || 36);
  const initials = initialsProp
    || name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('');
  return (
    <SAvatar
      className={cn('shrink-0', className)}
      style={{ width: px, height: px, ...style }}
    >
      {src && <AvatarImage src={src} alt={name} />}
      <AvatarFallback
        className="bg-gradient-to-br from-primary to-primary/70 text-primary-foreground font-semibold"
        style={{ fontSize: px * 0.4 }}
      >
        {initials || '?'}
      </AvatarFallback>
    </SAvatar>
  );
}

/* ---------- CopyButton ---------- */
export function CopyButton({ value, label = 'Copiar', size = 'sm', variant = 'ghost', ...rest }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(value ?? ''));
      setDone(true);
      sonnerToast.success('Copiado.');
      setTimeout(() => setDone(false), 1500);
    } catch {
      sonnerToast.error('Não consegui copiar.');
    }
  }
  return (
    <Button variant={variant} size={size} icon={done ? 'check' : 'copy'} onClick={copy} {...rest}>
      {label}
    </Button>
  );
}

/* ---------- StatCard ----------
   Quando `value` é numérico (ou string que vira número), usa CountingNumber
   do animate-ui — o número conta animado de 0 até o alvo ao entrar em vista.
   Quando é string não-numérica (ex.: "—", "—/—"), renderiza como texto. */
function parseStatValue(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string') return null;
  // "1.234" (pt-BR) ou "1,234" (en) ou "0" — remove separadores e tenta Number
  const digitsOnly = v.replace(/[.,\s]/g, '');
  if (/^\d+$/.test(digitsOnly)) return Number(digitsOnly);
  return null;
}

export function StatCard({ label, value, sub, icon, hue, loading, className, style }) {
  const num = parseStatValue(value);
  return (
    <Card className={cn('flex flex-col gap-1.5', className)} style={style}>
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{label}</span>
        {icon && (
          <span className="text-muted-foreground">
            {typeof icon === 'string' ? <DSIcon name={icon} size="sm" animate={false} /> : icon}
          </span>
        )}
      </div>
      <div className="text-2xl font-semibold text-foreground">
        {loading ? '—' : (
          num !== null
            ? <CountingNumber number={num} thousandSeparator="." />
            : value
        )}
      </div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </Card>
  );
}

/* ---------- DescriptionList ---------- */
export function DescriptionList({ items = [], children, className, style }) {
  if (children) return <dl className={cn('grid gap-2.5', className)} style={style}>{children}</dl>;
  return (
    <dl className={cn('grid gap-2.5', className)} style={style}>
      {items.map((it, i) => (
        <div key={i} className="flex justify-between gap-4 text-sm border-b border-border pb-2">
          <dt className="text-muted-foreground">{it.label}</dt>
          <dd className="text-foreground text-right m-0">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
