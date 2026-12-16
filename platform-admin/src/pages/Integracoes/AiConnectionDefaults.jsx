import React, { useEffect, useState } from 'react';
import { Card, Field, Input, Select } from '@/components/ds';
import { discoverConnection, getCodexModels } from '../../services/integrations';

const MODEL_CATALOG_PROVIDERS = new Set(['openai', 'anthropic', 'codex-cli']);

export default function AiConnectionDefaults({ connection, value, onChange }) {
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(false);
  const providerKey = connection?.provider_key;
  const model = typeof value?.default_model === 'string' && value.default_model
    ? value.default_model
    : typeof value?.model === 'string' ? value.model : '';
  const effort = typeof value?.default_reasoning_effort === 'string' ? value.default_reasoning_effort : '';
  const supportsEffort = providerKey === 'codex-cli'
    || (providerKey === 'openai' && /^(gpt-[56]|o\d)/i.test(model));
  const supportsXhigh = providerKey === 'codex-cli'
    || (providerKey === 'openai' && (/^gpt-6(?:[.-]|$)/i.test(model) || /^gpt-5\.(?:[4-9]|[1-9]\d)(?:[.-]|$)/i.test(model)));

  useEffect(() => {
    if (!connection?.id || !MODEL_CATALOG_PROVIDERS.has(providerKey)) {
      setModels([]);
      return undefined;
    }
    let mounted = true;
    setLoading(true);
    const load = providerKey === 'codex-cli'
      ? getCodexModels(connection.id).then((result) => result?.models || [])
      : discoverConnection(connection.id).then((resources) => (resources || [])
        .filter((resource) => resource.kind === 'model' && !/(embedding|whisper|transcri|moderation|dall-e|tts)/i.test(resource.id))
        .map((resource) => ({ value: resource.id, label: resource.name || resource.id })));
    load.then((items) => {
      if (mounted) setModels(Array.isArray(items) ? items : []);
    }).catch(() => {
      if (mounted) setModels([]);
    }).finally(() => {
      if (mounted) setLoading(false);
    });
    return () => { mounted = false; };
  }, [connection?.id, providerKey]);

  function update(key, nextValue) {
    onChange({
      ...value,
      [key]: nextValue,
      ...(key === 'default_model' && !nextValue ? { model: '' } : {}),
    });
  }

  return (
    <Card>
      <div style={{ padding: 20, display: 'grid', gap: 14 }}>
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Padrões de IA desta conexão</h2>
          <p style={{ fontSize: 12, margin: '4px 0 0', color: 'hsl(var(--muted-foreground))' }}>
            Valem quando uma tela não escolher outra opção. A análise mensal pode definir modelo e esforço próprios por relatório.
          </p>
        </div>
        <Field label="Modelo padrão" hint={providerKey === 'codex-cli' ? 'Padrão da conta mantém o modelo escolhido no Codex; um modelo explícito dá mais controle.' : 'Escolha da lista descoberta nesta conexão. Se a lista não carregar, informe o identificador do modelo.'}>
          {models.length ? (
            <Select value={model} disabled={loading} onChange={(event) => update('default_model', event.target.value)}>
              <option value="">Padrão da conta/conexão</option>
              {models.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              {model && !models.some((item) => item.value === model) && <option value={model}>{model} · salvo</option>}
            </Select>
          ) : (
            <Input value={model} onChange={(event) => update('default_model', event.target.value.trim())} placeholder={providerKey === 'codex-cli' ? 'Padrão da conta ou ID do modelo' : 'Ex.: gpt-4o-mini'} />
          )}
        </Field>
        <Field label="Esforço de raciocínio padrão" hint={supportsEffort ? 'Baixo tende a reduzir tokens de raciocínio; esforço maior pode consumir mais. A cota depende do modelo e do plano.' : 'Disponível para Codex CLI e modelos OpenAI de raciocínio compatíveis.'}>
          <Select value={supportsEffort ? effort : 'unavailable'} disabled={!supportsEffort} onChange={(event) => update('default_reasoning_effort', event.target.value)}>
            <option value="unavailable" disabled>Não disponível para o modelo selecionado</option>
            <option value="">Padrão do provedor</option>
            <option value="low">Baixo</option>
            <option value="medium">Médio</option>
            <option value="high">Alto</option>
            {(supportsXhigh || effort === 'xhigh') && <option value="xhigh" disabled={!supportsXhigh}>Extra alto{supportsXhigh ? '' : ' · incompatível com o modelo'}</option>}
          </Select>
        </Field>
        {loading && <span style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>Consultando modelos desta conexão…</span>}
      </div>
    </Card>
  );
}
