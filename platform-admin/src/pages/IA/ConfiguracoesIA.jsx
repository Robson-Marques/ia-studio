import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Badge, Banner, Button, Card, Checkbox, Field, FormGrid, FormRow,
  Input, NumericInput, PageHeader, Screen, Select, Spinner, useToast,
} from '@/components/ds';
import { ensureNativeAgent, listAgents, getAgent, updateAgent } from '../../services/ai';
import { usePermissions } from '../../hooks/usePermissions';
import AgentInferenceFields from './AgentInferenceFields';

// Configurações da IA — identidade e comportamento do atendimento. Reescrita
// na v0.13.28 usando o DS do painel (Card/Field/Select/Checkbox/PageHeader),
// pra herdar o Liquid Glass automaticamente via .ap-glass. A versão anterior
// era "tela-piloto" com CSS próprio (classes newnet-ai__*) e cores hardcoded
// — ficava sólida escura, quebrava o visual do painel.
const DEPTH = [
  { value: 4, label: 'Objetivo' },
  { value: 6, label: 'Equilibrado' },
  { value: 10, label: 'Detalhado' },
];

export default function ConfiguracoesIA() {
  const navigate = useNavigate();
  const toast = useToast();
  const { can } = usePermissions();
  const canWrite = can('ai.agents.write');
  const [agent, setAgent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [tone, setTone] = useState('amigável');
  const [emojis, setEmojis] = useState('none');
  const [brevity, setBrevity] = useState('medium');
  const [connectionId, setConnectionId] = useState('');
  const [model, setModel] = useState('default');
  const [effort, setEffort] = useState('');
  const [depth, setDepth] = useState(6);
  const [automatic, setAutomatic] = useState(false);
  const [delay, setDelay] = useState(12);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const record = canWrite
          ? await ensureNativeAgent()
          : await listAgents().then(({ items }) =>
              items.find((item) => item.name === 'Assistente Newnet') ||
              (items.length === 1 ? items[0] : null));
        if (!record) { if (active) setError('Agente oficial ainda não configurado.'); return; }
        const full = await getAgent(record.id);
        if (!active) return;
        setAgent(full);
        setName(full.persona?.name || '');
        setTone(full.persona?.tone || 'amigável');
        setEmojis(full.persona?.emojis === true ? 'moderate' : 'none');
        setBrevity(full.persona?.brevity || 'medium');
        setConnectionId(full.connection_id || '');
        setModel(full.model || 'default');
        setEffort(['low', 'medium', 'high', 'xhigh'].includes(full.reasoning_effort) ? full.reasoning_effort : '');
        setDepth(full.max_steps || 6);
        setAutomatic(full.conversation?.auto_reply === true);
        setDelay(full.conversation?.debounce_seconds ?? 12);
      } catch (err) { if (active) setError(err.message); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [canWrite]);

  async function save() {
    if (!agent || !canWrite) return;
    setSaving(true);
    try {
      const updated = await updateAgent(agent.id, {
        ...(connectionId ? { connection_id: connectionId } : {}),
        model: model.trim() || 'default',
        reasoning_effort: effort || null,
        persona: { ...(agent.persona || {}), name: name.trim(), tone,
          emojis: emojis === 'moderate', brevity },
        max_steps: Number(depth),
        conversation: { ...(agent.conversation || {}), auto_reply: automatic,
          debounce_seconds: Math.min(120, Math.max(1, Number(delay) || 12)),
          split_paragraphs: false },
      });
      setAgent(updated);
      toast.success('Configurações da IA salvas.');
    } catch (err) { toast.error(err.message); }
    finally { setSaving(false); }
  }

  const disabled = !canWrite || saving;

  return (
    <Screen as="div" className="space-y-6">
      <PageHeader
        title="Configurações da IA"
        subtitle="Identidade e comportamento do atendimento Newnet."
        actions={
          <Button variant="primary" loading={saving} disabled={!agent || disabled} onClick={save}>
            Salvar alterações
          </Button>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-12"><Spinner /></div>
      ) : error ? (
        <Banner tone="danger" title="Não foi possível carregar">{error}</Banner>
      ) : !agent ? (
        <Banner tone="warning" title="Agente indisponível">
          O agente oficial ainda não está configurado nesta instância.
        </Banner>
      ) : (
        <>
          <FormGrid columns={2}>
            <Card>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold">Identidade</h2>
                <Badge tone={agent.is_active ? 'success' : 'neutral'}>
                  {agent.is_active ? 'Disponível' : 'Desativado'}
                </Badge>
              </div>
              <FormRow>
                <Field label="Nome de atendimento">
                  <Input value={name} onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: Nete" maxLength={120} disabled={disabled} />
                </Field>
                <Field label="Tom de voz">
                  <Select value={tone} onChange={(e) => setTone(e.target.value)} disabled={disabled}>
                    <option value="amigável">Amigável</option>
                    <option value="formal">Formal</option>
                    <option value="informal">Informal</option>
                    <option value="técnica">Técnico</option>
                  </Select>
                </Field>
              </FormRow>
              <FormRow>
                <Field label="Emojis">
                  <Select value={emojis} onChange={(e) => setEmojis(e.target.value)} disabled={disabled}>
                    <option value="none">Não usar</option>
                    <option value="moderate">Moderados</option>
                  </Select>
                </Field>
                <Field label="Respostas">
                  <Select value={brevity} onChange={(e) => setBrevity(e.target.value)} disabled={disabled}>
                    <option value="short">Curtas</option>
                    <option value="medium">Equilibradas</option>
                    <option value="long">Detalhadas</option>
                  </Select>
                </Field>
              </FormRow>
              <AgentInferenceFields originalConnectionId={agent.connection_id} connectionId={connectionId}
                setConnectionId={setConnectionId} model={model} setModel={setModel}
                effort={effort} setEffort={setEffort} disabled={disabled} />
            </Card>

            <Card>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold">Atendimento</h2>
              </div>
              <FormRow>
                <Field label="Profundidade">
                  <Select value={depth} onChange={(e) => setDepth(Number(e.target.value))} disabled={disabled}>
                    {DEPTH.map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
                    {!DEPTH.some((entry) => entry.value === Number(depth)) &&
                      <option value={depth}>{depth} etapas (atual)</option>}
                  </Select>
                </Field>
                <Field label="Espera antes de responder" hint="segundos">
                  <NumericInput value={delay} onChange={(v) => setDelay(v)}
                    min={1} max={120} step={1} disabled={disabled} />
                </Field>
              </FormRow>
              <div className="mt-3">
                <Checkbox
                  label="Responder automaticamente às mensagens recebidas"
                  checked={automatic}
                  onChange={(e) => setAutomatic(e.target.checked)}
                  disabled={disabled}
                />
                <p className="text-xs text-muted-foreground mt-2">
                  Uma resposta por mensagem, com parágrafos na mesma bolha.
                  O envio automático exige o canal habilitado.
                </p>
              </div>
            </Card>
          </FormGrid>

          <Card className="ap-glass-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold">Conhecimento e canais</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Informações extras na base de conhecimento. Ações técnicas continuam internas.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {can('ai.knowledge.read') && (
                  <Button variant="secondary" icon="book-open" onClick={() => navigate('/ia/conhecimento')}>
                    Conhecimento
                  </Button>
                )}
                {can('comm.connectchat.read') && (
                  <Button variant="primary" icon="external-link" onClick={() => navigate('/connectchat/conversas')}>
                    Abrir ConnectChat
                  </Button>
                )}
                <Badge tone="neutral">WhatsApp · depois dos testes</Badge>
              </div>
            </div>
          </Card>
        </>
      )}
    </Screen>
  );
}
