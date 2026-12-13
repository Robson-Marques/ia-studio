import React, { useState } from 'react';
import { Button, Field, Input, Select, TextArea, useToast } from '@/components/ds';
import { runTool } from '../../../services/devtools';
import { Bancada, CampoConexao, useRun } from './_shared';

// Bancada > Ferramenta — roda uma ferramenta cadastrada (ou digitada) com
// uma entrada JSON. Opcional: anexar conexão se a ferramenta espera uma.
export function AbaFerramenta({ connections, tools }) {
  const toast = useToast();
  const { loading, result, error, run } = useRun();
  const [form, setForm] = useState({ tool_key: '', input: '{\n  \n}', connection_id: '' });
  const patch = (p) => setForm((prev) => ({ ...prev, ...p }));

  function enviar() {
    if (!form.tool_key.trim()) { toast.error('Escolha a ferramenta.'); return; }
    let input;
    try { input = JSON.parse(form.input); } catch { toast.error('A entrada não é um JSON válido.'); return; }
    if (typeof input !== 'object' || input === null || Array.isArray(input)) {
      toast.error('A entrada tem que ser um objeto JSON — { } com os campos dentro.');
      return;
    }
    run(() => runTool({ tool_key: form.tool_key.trim(), input, connection_id: form.connection_id || undefined }));
  }

  return (
    <Bancada loading={loading} result={result} error={error}>
      <Field label="Ferramenta" required hint={tools.length ? undefined : 'Nenhuma ferramenta cadastrada — escreva a chave dela à mão.'}>
        {tools.length ? (
          <Select value={form.tool_key} onChange={(e) => patch({ tool_key: e.target.value })}>
            <option value="">Selecione…</option>
            {tools.map((t) => <option key={t.id || t.key} value={t.key}>{t.name}</option>)}
          </Select>
        ) : (
          <Input value={form.tool_key} onChange={(e) => patch({ tool_key: e.target.value })} placeholder="consultar_estoque" />
        )}
      </Field>
      <CampoConexao
        connections={connections}
        value={form.connection_id}
        onChange={(v) => patch({ connection_id: v })}
        hint="Opcional — algumas ferramentas trabalham sobre uma conexão específica."
      />
      <Field label="Entrada" required hint="Em JSON, no formato que a ferramenta declara.">
        <TextArea
          rows={6}
          style={{ fontFamily: 'monospace', fontSize: 12 }}
          value={form.input}
          onChange={(e) => patch({ input: e.target.value })}
        />
      </Field>
      <Button variant="primary" icon="play" loading={loading} onClick={enviar}>Rodar a ferramenta</Button>
    </Bancada>
  );
}
