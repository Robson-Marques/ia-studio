import React, { useState } from 'react';
import { Button, Field, Input, TextArea, useToast } from '@/components/ds';
import { runExecute } from '../../../services/devtools';
import { Bancada, CampoConexao, useRun } from './_shared';

// Bancada > Operação — chama uma operação nomeada do conector (ex.: cliente.dados).
export function AbaOperacao({ connections }) {
  const toast = useToast();
  const { loading, result, error, run } = useRun();
  const [form, setForm] = useState({ connection_id: '', operation: '', params: '' });
  const patch = (p) => setForm((prev) => ({ ...prev, ...p }));

  function enviar() {
    if (!form.connection_id) { toast.error('Escolha a conexão.'); return; }
    if (!form.operation.trim()) { toast.error('Informe a operação.'); return; }
    let params;
    if (form.params.trim()) {
      try { params = JSON.parse(form.params); } catch { toast.error('Os parâmetros não são um JSON válido.'); return; }
    }
    run(() => runExecute({ connection_id: form.connection_id, operation: form.operation.trim(), params }));
  }

  return (
    <Bancada loading={loading} result={result} error={error}>
      <CampoConexao connections={connections} value={form.connection_id} onChange={(v) => patch({ connection_id: v })} required />
      <Field label="Operação" required hint='O nome que o conector expõe. Ex.: "cliente.dados".'>
        <Input
          value={form.operation}
          onChange={(e) => patch({ operation: e.target.value })}
          placeholder="cliente.dados"
          style={{ fontFamily: 'monospace' }}
        />
      </Field>
      <Field label="Parâmetros" hint="Em JSON. Vazio manda a operação sem argumento.">
        <TextArea
          rows={6}
          style={{ fontFamily: 'monospace', fontSize: 12 }}
          value={form.params}
          onChange={(e) => patch({ params: e.target.value })}
          placeholder='{ "login": "teste" }'
        />
      </Field>
      <Button variant="primary" icon="play" loading={loading} onClick={enviar}>Executar</Button>
    </Bancada>
  );
}
