import React, { useState } from 'react';
import { Button, Field, FormGrid, Input, NumericInput, TextArea, useToast } from '@/components/ds';
import { runAi } from '../../../services/devtools';
import { Bancada, CampoConexao, useRun } from './_shared';

// Bancada > IA — chama o provedor de IA escolhido com o modelo e prompt
// que o usuário digitar.
export function AbaIa({ connections }) {
  const toast = useToast();
  const { loading, result, error, run } = useRun();
  const [form, setForm] = useState({ connection_id: '', model: '', prompt: '', system: '', temperature: null, max_tokens: null });
  const patch = (p) => setForm((prev) => ({ ...prev, ...p }));

  function enviar() {
    if (!form.connection_id) { toast.error('Escolha a conexão de IA.'); return; }
    if (!form.model.trim()) { toast.error('Informe o modelo.'); return; }
    if (!form.prompt.trim()) { toast.error('Escreva o que pedir à IA.'); return; }
    run(() => runAi({
      connection_id: form.connection_id,
      model: form.model.trim(),
      prompt: form.prompt,
      system: form.system.trim() || undefined,
      temperature: form.temperature ?? undefined,
      max_tokens: form.max_tokens ?? undefined,
    }));
  }

  return (
    <Bancada loading={loading} result={result} error={error}>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <CampoConexao
          connections={connections}
          value={form.connection_id}
          onChange={(v) => patch({ connection_id: v })}
          required
          hint="Uma conexão de provedor de IA."
        />
        <Field label="Modelo" required>
          <Input value={form.model} onChange={(e) => patch({ model: e.target.value })} placeholder="gpt-4o-mini" />
        </Field>
      </div>
      <Field label="Instrução de fundo" hint="Opcional — o papel que a IA deve assumir antes de responder.">
        <TextArea rows={2} value={form.system} onChange={(e) => patch({ system: e.target.value })} placeholder="Você é um assistente…" />
      </Field>
      <Field label="Pedido" required>
        <TextArea rows={5} value={form.prompt} onChange={(e) => patch({ prompt: e.target.value })} />
      </Field>
      <FormGrid columns={2}>
        <Field label="Criatividade" hint="0 a 2. Vazio usa o padrão do modelo.">
          <NumericInput fullWidth value={form.temperature} onChange={(v) => patch({ temperature: v })} min={0} max={2} step={0.1} allowEmpty placeholder="0,7" />
        </Field>
        <Field label="Tamanho máximo da resposta" hint="Em tokens. Vazio usa o padrão.">
          <NumericInput fullWidth value={form.max_tokens} onChange={(v) => patch({ max_tokens: v })} min={1} max={8000} step={1} allowEmpty placeholder="1000" />
        </Field>
      </FormGrid>
      <Button variant="primary" icon="zap" loading={loading} onClick={enviar}>Perguntar à IA</Button>
    </Bancada>
  );
}
