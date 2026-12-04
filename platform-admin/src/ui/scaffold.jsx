import React from 'react';
import { DSIcon } from './icon';
import { Button, Card, Spinner } from './primitives';

// Scaffolds (moldes de tela) do kit. Versões enxutas e funcionais: arranjam
// cabeçalho + conteúdo em vidro, com a mesma API do DS. As telas passam o
// conteúdo como children, então o layout é preservado.

/* ---------- PageHeader ---------- */
export function PageHeader({ title, subtitle, actions, onBack, backLabel = 'Voltar', style }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, ...style }}>
      {onBack && (
        <button onClick={onBack} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6, background: 'none', border: 0, padding: 0, color: 'var(--su-text-muted)', fontSize: 13, cursor: 'pointer' }}>
          <DSIcon name="arrow-left" size="sm" animate={false} /> {backLabel}
        </button>
      )}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          {title && <h1 style={{ margin: 0, fontSize: 22, fontWeight: 600, color: 'var(--su-text-h1, var(--su-text-primary))', lineHeight: 1.25 }}>{title}</h1>}
          {subtitle && <p style={{ margin: '4px 0 0', fontSize: 13.5, color: 'var(--su-text-muted)' }}>{subtitle}</p>}
        </div>
        {actions && <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 }}>{actions}</div>}
      </div>
    </div>
  );
}

/* ---------- Screen (ritmo vertical, largura de leitura) ---------- */
export function Screen({ title, subtitle, actions, onBack, backLabel, tabs, loading, wide, children, style }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%', maxWidth: wide ? 'none' : 1280, marginInline: 'auto', minWidth: 0, ...style }}>
      {(title || actions || onBack) && <PageHeader title={title} subtitle={subtitle} actions={actions} onBack={onBack} backLabel={backLabel} />}
      {tabs}
      {loading ? <div style={{ padding: 48, display: 'flex', justifyContent: 'center' }}><Spinner /></div> : children}
    </div>
  );
}

export const ListScreen = Screen;
export const DetailScreen = Screen;
export const SettingsScreen = Screen;

/* ---------- FormScreen ---------- */
export function FormScreen({ title, subtitle, actions, onBack, backLabel, onSubmit, children, footer, loading, wide, style }) {
  return (
    <Screen title={title} subtitle={subtitle} actions={actions} onBack={onBack} backLabel={backLabel} wide={wide} style={style}>
      <form onSubmit={onSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {loading ? <div style={{ padding: 32, display: 'flex', justifyContent: 'center' }}><Spinner /></div> : children}
        {footer && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>{footer}</div>}
      </form>
    </Screen>
  );
}

/* ---------- SettingsSection ---------- */
export function SettingsSection({ title, description, children, actions, style }) {
  return (
    <Card style={{ display: 'flex', flexDirection: 'column', gap: 14, ...style }}>
      {(title || description || actions) && (
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            {title && <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--su-text-primary)' }}>{title}</div>}
            {description && <div style={{ fontSize: 13, color: 'var(--su-text-muted)', marginTop: 2 }}>{description}</div>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </Card>
  );
}

/* ---------- DashboardScreen ---------- */
export function DashboardScreen({ title, subtitle, actions, stats = [], statsCount, loading, children, style }) {
  const cols = statsCount || Math.min(stats.length || 1, 4);
  return (
    <Screen title={title} subtitle={subtitle} actions={actions} style={style}>
      {stats.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(200px, 1fr))`, gap: 16 }}>
          {stats.map((s, i) => (
            <Card key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 12.5, color: 'var(--su-text-muted)' }}>{s.label}</span>
                {s.icon && <span style={{ color: 'var(--su-action)' }}>{s.icon}</span>}
              </div>
              <div style={{ fontSize: 26, fontWeight: 600, color: 'var(--su-text-primary)' }}>{loading ? '—' : s.value}</div>
              {s.sub && <div style={{ fontSize: 12, color: 'var(--su-text-muted)' }}>{s.sub}</div>}
            </Card>
          ))}
        </div>
      )}
      {children}
    </Screen>
  );
}

/* ---------- MessageScreen (tela de trabalho contínuo) ---------- */
export function MessageScreen({ children, style }) {
  return <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, height: '100%', ...style }}>{children}</div>;
}

/* ---------- WizardScreen ---------- */
export function WizardScreen({ title, subtitle, steps = [], current = 0, onNext, onBack, nextLabel = 'Avançar', backLabel = 'Voltar', children, canNext = true, loading }) {
  return (
    <Screen title={title} subtitle={subtitle}>
      {steps.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {steps.map((s, i) => (
            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: i === current ? 'var(--su-action)' : 'var(--su-text-muted)', fontWeight: i === current ? 600 : 500 }}>
              <span style={{ width: 20, height: 20, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, background: i <= current ? 'var(--su-action)' : 'var(--su-surface-raised)', color: i <= current ? '#fff' : 'var(--su-text-muted)' }}>{i + 1}</span>
              {typeof s === 'string' ? s : s.label}
            </span>
          ))}
        </div>
      )}
      <Card>{children}</Card>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
        <Button variant="ghost" onClick={onBack} disabled={current === 0}>{backLabel}</Button>
        <Button variant="primary" onClick={onNext} loading={loading} disabled={!canNext}>{nextLabel}</Button>
      </div>
    </Screen>
  );
}

/* ---------- AuthLink ---------- */
export function AuthLink({ href = '#', onClick, children, style }) {
  return (
    <a href={href} onClick={onClick} style={{ display: 'inline-block', marginTop: 6, fontSize: 13, color: 'var(--su-action)', textDecoration: 'none', ...style }}>
      {children}
    </a>
  );
}

/* ---------- AuthScreen (login/convite em vidro, com campo refratado) ---------- */
export function AuthScreen({ brand, welcome, pitch, features = [], footer, title, subtitle, children }) {
  return (
    <div className="ap-glass-field" style={{ minHeight: '100dvh', display: 'flex', alignItems: 'stretch' }}>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', placeItems: 'center', padding: 24 }}>
        <div style={{ width: '100%', maxWidth: 940, display: 'grid', gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, .95fr)', gap: 28, alignItems: 'center' }} className="auth-split">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }} className="auth-pitch">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {brand?.logo && <span style={{ display: 'inline-flex', width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(145deg, var(--su-action), var(--su-action-strong, var(--su-action)))', color: '#fff', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.4)' }}>{brand.logo}</span>}
              {brand?.name && <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--su-text-primary)' }}>{brand.name}</span>}
            </div>
            {welcome && <h2 style={{ margin: 0, fontSize: 26, fontWeight: 600, color: 'var(--su-text-h1, var(--su-text-primary))' }}>{welcome}</h2>}
            {pitch && <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: 'var(--su-text-secondary)' }}>{pitch}</p>}
            {features.length > 0 && (
              <ul style={{ listStyle: 'none', margin: '4px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
                {features.map((f, i) => (
                  <li key={i} style={{ display: 'flex', gap: 10, fontSize: 13.5, color: 'var(--su-text-secondary)' }}>
                    <span style={{ color: 'var(--su-action)', marginTop: 1 }}><DSIcon name={f.icon} size="sm" animate={false} /></span>
                    {f.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="ap-glass" style={{ padding: 26, borderRadius: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
            {title && <div><div style={{ fontSize: 18, fontWeight: 600, color: 'var(--su-text-primary)' }}>{title}</div>{subtitle && <div style={{ fontSize: 13, color: 'var(--su-text-muted)', marginTop: 3 }}>{subtitle}</div>}</div>}
            {children}
          </div>
        </div>
      </div>
      {footer && <div style={{ position: 'fixed', bottom: 12, left: 0, right: 0, textAlign: 'center', fontSize: 11.5, color: 'var(--su-text-muted)' }}>{footer}</div>}
    </div>
  );
}
