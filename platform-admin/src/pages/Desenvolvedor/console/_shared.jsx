import React, { useState } from 'react';
import { Card, Field, Select, Spinner, CopyButton, useToast } from '@/components/ds';

// Peças compartilhadas da Bancada de testes. Uma pergunta por arquivo (regra
// de coesão do Aquapark): este aqui reúne SÓ os 3 componentes-base + o hook
// de execução, pra não repetir em cada aba. As abas em si vivem em
// console/Aba<Canal>.jsx.

export function Resposta({ loading, result, error }) {
  const texto = result === undefined ? '' : (typeof result === 'string' ? result : JSON.stringify(result, null, 2));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p style={{ fontSize: 13, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>O que voltou</p>
        {texto && <CopyButton value={texto} label="Copiar" />}
      </div>
      <div
        style={{
          border: '1px solid hsl(var(--border))', borderRadius: 8, padding: 12,
          minHeight: 180, maxHeight: 440, overflow: 'auto',
        }}
      >
        {loading ? (
          <div className="flex items-center gap-2" style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>
            <Spinner size="sm" /> Executando…
          </div>
        ) : error ? (
          <pre style={{
            fontFamily: 'monospace', fontSize: 11, margin: 0,
            whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'hsl(var(--destructive))',
          }}>
            {error}
          </pre>
        ) : result !== undefined ? (
          <pre style={{
            fontFamily: 'monospace', fontSize: 11, margin: 0,
            whiteSpace: 'pre-wrap', wordBreak: 'break-word', color: 'hsl(var(--muted-foreground))',
          }}>
            {texto}
          </pre>
        ) : (
          <p style={{ fontSize: 12, margin: 0, color: 'hsl(var(--muted-foreground))' }}>Execute para ver o resultado.</p>
        )}
      </div>
    </div>
  );
}

export function CampoConexao({ value, onChange, connections, required, hint }) {
  return (
    <Field label="Conexão" required={required} hint={hint}>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Selecione…</option>
        {connections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
    </Field>
  );
}

// Casca comum das cinco abas: formulário à esquerda, resposta à direita.
export function Bancada({ children, loading, result, error }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card><div style={{ padding: 20 }} className="space-y-4">{children}</div></Card>
      <Card><div style={{ padding: 20 }}><Resposta loading={loading} result={result} error={error} /></div></Card>
    </div>
  );
}

// Estado de execução de uma aba. O erro aparece nos DOIS lugares de propósito:
// o toast avisa que acabou, e o painel guarda o texto inteiro para ser lido e
// copiado.
export function useRun() {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(undefined);
  const [error, setError] = useState('');
  async function run(fn) {
    setLoading(true); setError(''); setResult(undefined);
    try {
      setResult(await fn());
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }
  return { loading, result, error, run };
}
