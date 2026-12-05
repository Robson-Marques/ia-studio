import React, { forwardRef } from 'react';
import { DSIcon } from './icon';

// Controles de formulário do kit (substituem Field/Input/Select/TextArea/
// Checkbox/Radio/Switch/NumericInput/PhoneInput/CheckGroup/FormGrid/FormRow do
// DS). API compatível; estilo Liquid Glass por tokens.

const fieldBase = {
  width: '100%', height: 40, padding: '0 12px', borderRadius: 10,
  background: 'var(--su-surface-subtle)', color: 'var(--su-text-primary)',
  border: '1px solid var(--su-border-default)', fontSize: 14, outline: 'none',
  /* sem backdrop-filter: cada Input numa tela com N campos pagava o custo
     do blur e o efeito visual é imperceptível no tamanho de um input. */
};

/* ---------- Field (rótulo + controle + dica/erro) ---------- */
export function Field({ label, hint, error, required, children, htmlFor, style }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, ...style }}>
      {label && (
        <label htmlFor={htmlFor} style={{ fontSize: 13, fontWeight: 500, color: 'var(--su-text-secondary)' }}>
          {label}{required && <span style={{ color: 'var(--su-danger)' }}> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <span style={{ fontSize: 12, color: 'var(--su-danger-fg, var(--su-danger))' }}>{error}</span>
      ) : hint ? (
        <span style={{ fontSize: 12, color: 'var(--su-text-muted)' }}>{hint}</span>
      ) : null}
    </div>
  );
}

/* ---------- Input ---------- */
export const Input = forwardRef(function Input({ style, invalid, ...rest }, ref) {
  return (
    <input
      ref={ref}
      style={{ ...fieldBase, borderColor: invalid ? 'var(--su-danger)' : fieldBase.border, ...style }}
      {...rest}
    />
  );
});

/* ---------- TextArea ---------- */
export const TextArea = forwardRef(function TextArea({ rows = 4, style, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      style={{ ...fieldBase, height: 'auto', padding: '10px 12px', resize: 'vertical', lineHeight: 1.5, ...style }}
      {...rest}
    />
  );
});

/* ---------- Select ---------- */
export const Select = forwardRef(function Select({ children, style, ...rest }, ref) {
  return (
    <div style={{ position: 'relative' }}>
      <select
        ref={ref}
        style={{ ...fieldBase, appearance: 'none', paddingRight: 34, cursor: 'pointer', ...style }}
        {...rest}
      >
        {children}
      </select>
      <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--su-text-muted)' }}>
        <DSIcon name="chevron-down" size="sm" animate={false} />
      </span>
    </div>
  );
});

/* ---------- Checkbox / Radio ---------- */
export function Checkbox({ label, style, ...rest }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 9, fontSize: 14, color: 'var(--su-text-primary)', cursor: 'pointer', ...style }}>
      <input type="checkbox" style={{ width: 17, height: 17, accentColor: 'var(--su-action)', cursor: 'pointer' }} {...rest} />
      {label && <span>{label}</span>}
    </label>
  );
}
export function Radio({ label, style, ...rest }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 9, fontSize: 14, color: 'var(--su-text-primary)', cursor: 'pointer', ...style }}>
      <input type="radio" style={{ width: 17, height: 17, accentColor: 'var(--su-action)', cursor: 'pointer' }} {...rest} />
      {label && <span>{label}</span>}
    </label>
  );
}

/* ---------- Switch ---------- */
export function Switch({ checked, onChange, label, disabled, style }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1, ...style }}>
      <span
        onClick={() => !disabled && onChange?.({ target: { checked: !checked } })}
        style={{
          width: 40, height: 23, borderRadius: 999, padding: 2, flex: '0 0 auto',
          background: checked ? 'var(--su-action)' : 'var(--su-surface-raised)',
          border: '1px solid var(--su-border-default)', transition: 'background .15s', position: 'relative',
        }}
      >
        <span style={{ display: 'block', width: 17, height: 17, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.4)', transform: `translateX(${checked ? 17 : 0}px)`, transition: 'transform .15s' }} />
      </span>
      {label && <span style={{ fontSize: 14, color: 'var(--su-text-primary)' }}>{label}</span>}
    </label>
  );
}

/* ---------- NumericInput ---------- */
export const NumericInput = forwardRef(function NumericInput({ style, ...rest }, ref) {
  return <input ref={ref} type="number" inputMode="numeric" style={{ ...fieldBase, ...style }} {...rest} />;
});

/* ---------- CheckGroup (fieldset de opções) ---------- */
export function CheckGroup({ label, hint, children, style }) {
  return (
    <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8, ...style }}>
      {label && <legend style={{ fontSize: 13, fontWeight: 500, color: 'var(--su-text-secondary)', padding: 0, marginBottom: 2 }}>{label}</legend>}
      {children}
      {hint && <span style={{ fontSize: 12, color: 'var(--su-text-muted)' }}>{hint}</span>}
    </fieldset>
  );
}

/* ---------- FormGrid / FormRow ---------- */
export function FormGrid({ columns = 2, children, style }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 16, ...style }}>
      {children}
    </div>
  );
}
export function FormRow({ children, style }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12, ...style }}>
      {children}
    </div>
  );
}

/* ---------- PhoneInput (E.164 só-dígitos, com DDI) ----------
   Versão enxuta do padrão do painel: guarda o valor em E.164 só-dígitos SEM
   `+` (ex.: 5527999998888). Mostra DDI + número. O seletor de país completo
   (bandeira + busca) entra na passada final; aqui o DDI é editável. */
const onlyDigits = (s) => String(s || '').replace(/\D/g, '');
export function PhoneInput({ value = '', onChange, defaultDdi = '55', placeholder = '(27) 99999-8888', style }) {
  const digits = onlyDigits(value);
  const ddi = digits.startsWith(defaultDdi) ? defaultDdi : (digits.slice(0, 2) || defaultDdi);
  const rest = digits.startsWith(ddi) ? digits.slice(ddi.length) : digits;
  function emit(nextDdi, nextRest) {
    const v = onlyDigits(nextDdi) + onlyDigits(nextRest);
    onChange?.({ target: { value: v } });
  }
  return (
    <div style={{ display: 'flex', gap: 8, ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, ...fieldBase, width: 84, flex: '0 0 auto' }}>
        <span style={{ color: 'var(--su-text-muted)' }}>+</span>
        <input value={ddi} onChange={(e) => emit(e.target.value, rest)} inputMode="numeric"
          style={{ width: '100%', border: 0, background: 'transparent', color: 'inherit', outline: 'none', fontSize: 14 }} />
      </div>
      <input value={rest} onChange={(e) => emit(ddi, e.target.value)} placeholder={placeholder} inputMode="tel"
        style={{ ...fieldBase, flex: 1 }} />
    </div>
  );
}
