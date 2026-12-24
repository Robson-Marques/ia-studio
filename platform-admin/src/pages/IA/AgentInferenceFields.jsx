import React, { useEffect, useState } from 'react';
import { Field, FormRow, Input, Select } from '@/components/ds';
import { discoverConnection, getCodexModels, listConnections } from '../../services/integrations';

const AI_PROVIDERS = new Set(['openai', 'anthropic', 'openrouter', 'groq', 'deepseek', 'mistral', 'azure-openai', 'cohere', 'codex-cli']);
const EFFORTS = [
  { value: 'low', label: 'Baixo' }, { value: 'medium', label: 'Médio' },
  { value: 'high', label: 'Alto' }, { value: 'xhigh', label: 'Extra alto' },
];

export default function AgentInferenceFields({ originalConnectionId, connectionId, setConnectionId, model, setModel, effort, setEffort, disabled }) {
  const [connections, setConnections] = useState([]);
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const catalogConnectionId = connectionId || (connections.length === 1 ? connections[0].id : '');
  const needsConnection = !connectionId && connections.length > 1;
  const connection = connections.find((item) => item.id === catalogConnectionId);
  const provider = connection?.provider_key;
  const effectiveModel = model === 'default'
    ? connection?.config?.default_model || connection?.config?.model || '' : model;
  const supportsEffort = !provider || provider === 'codex-cli'
    || (provider === 'openai' && (!effectiveModel || /^(gpt-[56]|o\d)/i.test(effectiveModel)));
  const supportsXhigh = !provider || provider === 'codex-cli'
    || (provider === 'openai' && (/^gpt-6(?:[.-]|$)/i.test(effectiveModel)
      || /^gpt-5\.(?:[4-9]|[1-9]\d)(?:[.-]|$)/i.test(effectiveModel)));

  useEffect(() => {
    let active = true;
    listConnections().then(({ items }) => {
      if (!active) return;
      const available = items.filter((item) => item.status === 'ACTIVE' && AI_PROVIDERS.has(item.provider_key));
      setConnections(available);
    }).catch(() => { if (active) setCatalogUnavailable(true); });
    return () => { active = false; };
    // A conexão inicial é resolvida uma vez ao abrir a identidade.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setModels([]);
    setLoading(false);
    if (!catalogConnectionId || !provider) return undefined;
    let active = true;
    setLoading(true);
    setCatalogUnavailable(false);
    const request = provider === 'codex-cli'
      ? getCodexModels(catalogConnectionId).then((result) => result?.models || [])
      : discoverConnection(catalogConnectionId).then((items) => (items || [])
        .filter((item) => item.kind === 'model' && !/(embedding|whisper|transcri|moderation|dall-e|tts)/i.test(item.id))
        .map((item) => ({ value: item.id, label: item.name || item.id })));
    request.then((items) => {
      if (!active) return;
      const available = Array.isArray(items) ? items.filter((item) => item.value && item.value !== 'default') : [];
      setModels(available);
      setCatalogUnavailable(available.length === 0);
    })
      .catch(() => { if (active) setCatalogUnavailable(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [catalogConnectionId, provider]);

  function changeConnection(id) {
    setConnectionId(id);
    setModel('default');
    setEffort('');
  }

  function changeModel(value) {
    if (!connectionId && catalogConnectionId) setConnectionId(catalogConnectionId);
    setModel(value);
    setEffort('');
  }

  function changeEffort(value) {
    if (!connectionId && catalogConnectionId) setConnectionId(catalogConnectionId);
    setEffort(value);
  }

  return (
    <>
      {!originalConnectionId && connections.length > 1 && (
        <Field label="Conexão de IA">
          <Select value={connectionId} disabled={disabled} onChange={(event) => changeConnection(event.target.value)}>
            <option value="">Automática</option>
            {connections.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </Select>
        </Field>
      )}
      <FormRow>
        <Field label="Modelo" hint={catalogUnavailable ? 'Catálogo indisponível; informe o ID do modelo ou use o padrão.' : undefined}>
          {models.length > 0 ? (
            <Select value={model} disabled={disabled || loading || needsConnection} onChange={(event) => changeModel(event.target.value)}>
              <option value="default">Padrão da conexão</option>
              {models.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              {model !== 'default' && !models.some((item) => item.value === model) && <option value={model}>{model} · salvo</option>}
            </Select>
          ) : (
            <Input value={model === 'default' ? '' : model} disabled={disabled || loading || needsConnection}
              placeholder={loading ? 'Carregando modelos…' : 'Padrão da conexão ou ID do modelo'} maxLength={120}
              onChange={(event) => changeModel(event.target.value.trim() || 'default')} />
          )}
        </Field>
        <Field label="Esforço de raciocínio">
          <Select value={supportsEffort ? effort : ''} disabled={disabled || !supportsEffort || needsConnection}
            onChange={(event) => changeEffort(event.target.value)}>
            <option value="">{supportsEffort ? 'Padrão da conexão' : 'Não disponível para este modelo'}</option>
            {supportsEffort && EFFORTS.filter((item) => item.value !== 'xhigh' || supportsXhigh || effort === 'xhigh')
              .map((item) => <option key={item.value} value={item.value} disabled={item.value === 'xhigh' && !supportsXhigh}>{item.label}</option>)}
          </Select>
        </Field>
      </FormRow>
    </>
  );
}
