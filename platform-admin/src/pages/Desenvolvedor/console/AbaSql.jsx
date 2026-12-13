import React, { useState } from 'react';
import { Banner, Button, Field, TextArea, useToast } from '@/components/ds';
import { runSql } from '../../../services/devtools';
import { Bancada, CampoConexao, useRun } from './_shared';

// Bancada > SQL — consulta em conexão de banco. O backend recusa comando que
// grava, altera ou apaga; aqui é só leitura.
export function AbaSql({ connections }) {
  const toast = useToast();
  const { loading, result, error, run } = useRun();
  const [form, setForm] = useState({ connection_id: '', sql: '' });
  const patch = (p) => setForm((prev) => ({ ...prev, ...p }));

  function enviar() {
    if (!form.connection_id) { toast.error('Escolha a conexão.'); return; }
    if (!form.sql.trim()) { toast.error('Escreva a consulta.'); return; }
    run(() => runSql({ connection_id: form.connection_id, sql: form.sql }));
  }

  return (
    <Bancada loading={loading} result={result} error={error}>
      <Banner tone="warning">
        Somente consulta. Comando que grava, altera ou apaga é recusado pelo servidor — não dá para estragar dado daqui.
      </Banner>
      <CampoConexao
        connections={connections}
        value={form.connection_id}
        onChange={(v) => patch({ connection_id: v })}
        required
        hint="Precisa ser uma conexão de banco de dados."
      />
      <Field label="Consulta" required>
        <TextArea
          rows={7}
          style={{ fontFamily: 'monospace', fontSize: 12 }}
          value={form.sql}
          onChange={(e) => patch({ sql: e.target.value })}
          placeholder="SELECT * FROM clientes LIMIT 10"
        />
      </Field>
      <Button variant="primary" icon="play" loading={loading} onClick={enviar}>Consultar</Button>
    </Bancada>
  );
}
