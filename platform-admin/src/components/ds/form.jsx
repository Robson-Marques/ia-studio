// ─────────────────────────────────────────────────────────────────
// IMPLEMENTAÇÃO SHADCN SOB ALIAS LEGADO (@ui) — ver primitives.jsx.
// DÉBITO: mover pra src/components/ui/ e trocar alias.
// ─────────────────────────────────────────────────────────────────
import React, { forwardRef } from 'react';
import { DSIcon } from './icon';
import { Input as SInput } from '@/components/ui/input';
import { Textarea as STextarea } from '@/components/ui/textarea';
import { Label as SLabel } from '@/components/ui/label';
import { Checkbox as SCheckbox } from '@/components/ui/checkbox';
import { Switch as SSwitch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';

/* ---------- Field (rótulo + controle + dica/erro) ---------- */
export function Field({ label, hint, error, required, children, htmlFor, className, style }) {
  return (
    <div className={cn('flex flex-col gap-1.5 min-w-0', className)} style={style}>
      {label && (
        <SLabel htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
          {label}
          {required && <span className="text-destructive"> *</span>}
        </SLabel>
      )}
      {children}
      {error ? (
        <span className="text-xs text-destructive">{error}</span>
      ) : hint ? (
        <span className="text-xs text-muted-foreground">{hint}</span>
      ) : null}
    </div>
  );
}

/* ---------- Input ---------- */
export const Input = forwardRef(function Input({ className, style, invalid, ...rest }, ref) {
  return (
    <SInput
      ref={ref}
      className={cn('rounded-lg', invalid && 'border-destructive focus-visible:ring-destructive', className)}
      style={style}
      {...rest}
    />
  );
});

/* ---------- TextArea ---------- */
export const TextArea = forwardRef(function TextArea({ rows = 4, className, style, ...rest }, ref) {
  return (
    <STextarea
      ref={ref}
      rows={rows}
      className={cn('rounded-lg', className)}
      style={style}
      {...rest}
    />
  );
});

/* ---------- Select (Radix Select animado via animate-ui) ----------
   Consome children `<option value="x">Label</option>` como no Studio UI
   original — faz parse dos children e renderiza como SelectItem internamente.
   API `value`, `onChange={(e) => ...}` mantida pros ~24 consumidores. */
import {
  Select as SRoot, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/select';

function flattenOptions(children) {
  const out = [];
  React.Children.forEach(children, (child) => {
    if (!child) return;
    if (child.type === 'option') {
      out.push({
        value: String(child.props.value ?? child.props.children ?? ''),
        label: child.props.children,
        disabled: child.props.disabled,
      });
    } else if (child.type === 'optgroup') {
      // optgroup vira cabeçalho + itens
      out.push({ group: child.props.label });
      React.Children.forEach(child.props.children, (opt) => {
        if (!opt) return;
        out.push({
          value: String(opt.props.value ?? opt.props.children ?? ''),
          label: opt.props.children,
          disabled: opt.props.disabled,
        });
      });
    }
  });
  return out;
}

export const Select = forwardRef(function Select(
  { children, value, onChange, disabled, placeholder, className, style, ...rest },
  ref
) {
  const options = flattenOptions(children);
  return (
    <SRoot
      value={value !== undefined ? String(value) : undefined}
      onValueChange={(v) => onChange?.({ target: { value: v } })}
      disabled={disabled}
    >
      <SelectTrigger ref={ref} className={cn('rounded-lg', className)} style={style} {...rest}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o, i) =>
          o.group
            ? (<div key={`g-${i}`} className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">{o.group}</div>)
            : (<SelectItem key={`${o.value}-${i}`} value={o.value} disabled={o.disabled}>{o.label}</SelectItem>)
        )}
      </SelectContent>
    </SRoot>
  );
});

/* ---------- Checkbox / Radio ----------
   API legado: <Checkbox label="..." checked={} onChange={e=>...} />.
   Usamos <SCheckbox> (Radix) por baixo mas emulamos a interface onChange(e). */
export function Checkbox({ label, checked, onChange, disabled, className, style, id, ...rest }) {
  const cid = id || React.useId();
  return (
    <label htmlFor={cid} className={cn('inline-flex items-center gap-2.5 text-sm text-foreground cursor-pointer', disabled && 'cursor-not-allowed opacity-50', className)} style={style}>
      <SCheckbox
        id={cid}
        checked={!!checked}
        disabled={disabled}
        onCheckedChange={(v) => onChange?.({ target: { checked: v === true } })}
        {...rest}
      />
      {label && <span>{label}</span>}
    </label>
  );
}

export function Radio({ label, checked, onChange, value, name, disabled, className, style, id, ...rest }) {
  const rid = id || React.useId();
  // Não envolvemos em RadioGroup aqui porque os consumidores usam <Radio>
  // soltos; mantemos como input nativo (aceita name + value).
  return (
    <label htmlFor={rid} className={cn('inline-flex items-center gap-2.5 text-sm text-foreground cursor-pointer', disabled && 'cursor-not-allowed opacity-50', className)} style={style}>
      <input
        id={rid}
        type="radio"
        checked={!!checked}
        onChange={onChange}
        value={value}
        name={name}
        disabled={disabled}
        className="h-4 w-4 accent-primary cursor-pointer"
        {...rest}
      />
      {label && <span>{label}</span>}
    </label>
  );
}

/* ---------- Switch ---------- */
export function Switch({ checked, onChange, label, disabled, className, style }) {
  return (
    <label className={cn('inline-flex items-center gap-2.5 cursor-pointer', disabled && 'cursor-not-allowed opacity-60', className)} style={style}>
      <SSwitch
        checked={!!checked}
        disabled={disabled}
        onCheckedChange={(v) => onChange?.({ target: { checked: v } })}
      />
      {label && <span className="text-sm text-foreground">{label}</span>}
    </label>
  );
}

/* ---------- NumericInput ---------- */
export const NumericInput = forwardRef(function NumericInput({ className, style, ...rest }, ref) {
  return (
    <SInput
      ref={ref}
      type="number"
      inputMode="numeric"
      className={cn('rounded-lg', className)}
      style={style}
      {...rest}
    />
  );
});

/* ---------- CheckGroup (fieldset de opções) ---------- */
export function CheckGroup({ label, hint, children, className, style }) {
  return (
    <fieldset className={cn('border-0 m-0 p-0 flex flex-col gap-2', className)} style={style}>
      {label && <legend className="text-xs font-medium text-muted-foreground p-0 mb-0.5">{label}</legend>}
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </fieldset>
  );
}

/* ---------- FormGrid / FormRow ---------- */
export function FormGrid({ columns = 2, children, className, style }) {
  return (
    <div className={cn('grid gap-4', className)} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, ...style }}>
      {children}
    </div>
  );
}

export function FormRow({ children, className, style }) {
  return (
    <div className={cn('flex flex-wrap items-start gap-3', className)} style={style}>
      {children}
    </div>
  );
}

/* ---------- PhoneInput (E.164 só-dígitos, com DDI) ----------
   Mantém API/semântica do original. O seletor de país completo fica como
   débito futuro (precisa de Combobox do shadcn com busca). */
const onlyDigits = (s) => String(s || '').replace(/\D/g, '');

export function PhoneInput({ value = '', onChange, defaultDdi = '55', placeholder = '(27) 99999-8888', className, style }) {
  const digits = onlyDigits(value);
  const ddi = digits.startsWith(defaultDdi) ? defaultDdi : (digits.slice(0, 2) || defaultDdi);
  const rest = digits.startsWith(ddi) ? digits.slice(ddi.length) : digits;
  function emit(nextDdi, nextRest) {
    const v = onlyDigits(nextDdi) + onlyDigits(nextRest);
    onChange?.({ target: { value: v } });
  }
  return (
    <div className={cn('flex gap-2', className)} style={style}>
      <div className="flex items-center gap-1 h-10 w-20 shrink-0 rounded-lg border border-input bg-background px-3 text-sm">
        <span className="text-muted-foreground">+</span>
        <input
          value={ddi}
          onChange={(e) => emit(e.target.value, rest)}
          inputMode="numeric"
          className="w-full border-0 bg-transparent text-inherit outline-none text-sm"
        />
      </div>
      <SInput
        value={rest}
        onChange={(e) => emit(ddi, e.target.value)}
        placeholder={placeholder}
        inputMode="tel"
        className="flex-1 rounded-lg"
      />
    </div>
  );
}
