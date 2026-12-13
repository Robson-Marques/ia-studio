import React, { useState } from 'react';
import { Button, Field, Input, Select, TextArea, useToast } from '@/components/ds';
import { runHttp } from '../../../services/devtools';
import { Bancada, CampoConexao, useRun } from './_shared';

const METODOS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

// Bancada > HTTP — requisição HTTP arbitrária. Opcional: anexar a uma
// conexão pra reaproveitar a autenticação dela.
export function AbaHttp({ connections }) {
  const toast = useToast();
  const { loading, result, error, run } = useRun();
  const [form, setForm] = useState({ method: 'GET', url: '', connection_id: '', headers: '', body: '' });
  const patch = (p) => setForm((prev) => ({ ...prev, ...p }));

  function enviar() {
    if (!form.url.trim()) { toast.error('Informe o endereço.'); return; }
    let headers;
    if (form.headers.trim()) {
      try {
        const obj = JSON.parse(form.headers);
        headers = Object.entries(obj).map(([key, value]) => ({ key, value: String(value) }));
      } catch {
        toast.error('Os cabeçalhos não são um JSON válido. Use { "Authorization": "Bearer …" }.');
        return;
      }
    }
    let body;
    if (form.body.trim()) {
      // Texto que não é JSON vai como texto — é útil testar endpoint que espera
      // form-urlencoded ou XML, e recusar aqui só atrapalharia.
      try { body = JSON.parse(form.body); } catch { body = form.body; }
    }
    run(() => runHttp({
      method: form.method,
      url: form.url.trim(),
      headers,
      body,
      connection_id: form.connection_id || undefined,
    }));
  }

  return (
    <Bancada loading={loading} result={result} error={error}>
      <div className="grid grid-cols-[120px_1fr] gap-2 items-end">
        <Field label="Método">
          <Select value={form.method} onChange={(e) => patch({ method: e.target.value })}>
            {METODOS.map((m) => <option key={m} value={m}>{m}</option>)}
          </Select>
        </Field>
        <Field label="Endereço" required>
          <Input value={form.url} onChange={(e) => patch({ url: e.target.value })} placeholder="https://api.exemplo.com/v1/recurso" />
        </Field>
      </div>
      <CampoConexao
        connections={connections}
        value={form.connection_id}
        onChange={(v) => patch({ connection_id: v })}
        hint="Opcional — escolha uma conexão para reaproveitar a autenticação dela."
      />
      <Field label="Cabeçalhos" hint='Opcional, em JSON. Ex.: { "Authorization": "Bearer …" }'>
        <TextArea
          rows={3}
          style={{ fontFamily: 'monospace', fontSize: 12 }}
          value={form.headers}
          onChange={(e) => patch({ headers: e.target.value })}
        />
      </Field>
      <Field label="Corpo" hint="Opcional. Aceita JSON ou texto puro.">
        <TextArea
          rows={4}
          style={{ fontFamily: 'monospace', fontSize: 12 }}
          value={form.body}
          onChange={(e) => patch({ body: e.target.value })}
        />
      </Field>
      <Button variant="primary" icon="send" loading={loading} onClick={enviar}>Enviar</Button>
    </Bancada>
  );
}
