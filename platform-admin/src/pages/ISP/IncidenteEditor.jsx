import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Screen, PageHeader, Tabs, Card, Badge, ConfirmDialog, FormGrid, Field, Input, Select, TextArea, Button, Checkbox, CheckGroup, useToast, Spinner } from '@/components/ds';
import {
  getIncident, createIncident, updateIncident,
  activateIncident, resolveIncident,
} from '../../services/isp';
import { listConnections } from '../../services/integrations';
import { usePermissions } from '../../hooks/usePermissions';
import { INCIDENT_STATUS, INCIDENT_MODES, SCOPE_FIELDS } from './isp.constants';
import AfetadosTab from './incident/AfetadosTab';

// ISP/IncidenteEditor — o incidente inteiro numa rota (v0.9.92).
//
// Rotas: /isp/incidentes/novo  ·  /isp/incidentes/:id
//
// Absorveu três overlays do legado:
//  · `IncidentModal` (tinha `TextArea` da mensagem) → é a aba **Informativo**;
//  · `TargetsModal` (tabela de afetados + resolver + vincular manual) → é a aba
//    **Afetados**. Era uma bancada inteira dentro de um Modal `size="lg"`, com
//    uma tabela de scroll interno de 320px e um form de 4 campos no rodapé;
//  · os 5 botões da linha da lista → cabeçalho desta tela, onde a decisão de
//    ativar/disparar é tomada vendo o modo e a contagem de afetados.
//
// O que **segue Modal**: o passo do disparo (só `NumericInput` de rate) e o
// `ConfirmDialog` — nenhum tem `TextArea`, e o segundo é confirmação, o caso
// canônico de overlay.

const TABS = [
  { id: 'info',     label: 'Informativo' },
  { id: 'afetados', label: 'Afetados' },
];

function blankForm() {
  return {
    title: '', message: '', forecast: '', connection_id: '', comm_mode: 'REACTIVE',
    scope: {}, suppress_os: false, inform_forecast: true, notify_normalization: false, auto_detect: false,
  };
}

export default function IncidenteEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { can } = usePermissions();

  const canWrite = can('isp.incidents.write');
  const canActivate = can('isp.incidents.activate');
  const canDispatch = can('isp.incidents.dispatch');

  const isEdit = !!id;
  const [incident, setIncident] = useState(null);
  const [form, setForm] = useState(blankForm());
  const [connections, setConnections] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState('info');

  // { kind: 'activate' | 'resolve' } — confirmação das transições de estado.
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);

  async function loadIncident() {
    if (!isEdit) { setForm(blankForm()); return; }
    setLoading(true);
    try {
      const inc = await getIncident(id);
      setIncident(inc);
      const t = inc.toggles || {};
      setForm({
        title: inc.title || '',
        message: inc.message || '',
        forecast: inc.forecast || '',
        connection_id: inc.connection_id || '',
        comm_mode: inc.comm_mode || 'REACTIVE',
        scope: inc.scope || {},
        suppress_os: !!t.suppress_os,
        inform_forecast: t.inform_forecast !== false,
        notify_normalization: !!t.notify_normalization,
        auto_detect: !!inc.auto_detect,
      });
    } catch (err) {
      toast.error(err.message);
      navigate('/isp/incidentes', { replace: true });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadIncident(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    listConnections()
      .then((r) => { if (alive) setConnections((r.items || []).filter((c) => c.provider_key === 'ixc')); })
      .catch(() => { if (alive) setConnections([]); });
    return () => { alive = false; };
  }, []);

  const patch = (p) => setForm((prev) => ({ ...prev, ...p }));
  const patchScope = (k, v) => setForm((prev) => ({ ...prev, scope: { ...prev.scope, [k]: v } }));

  const status = incident?.status || 'DRAFT';
  const isProactive = form.comm_mode !== 'REACTIVE';

  async function handleSave() {
    if (!canWrite) { toast.error('Sem permissão.'); return; }
    if (!form.title.trim()) { toast.error('Informe o título.'); setTab('info'); return; }
    if (!form.connection_id) { toast.error('Selecione a conexão do provedor.'); setTab('info'); return; }

    const scope = {};
    for (const f of SCOPE_FIELDS) {
      const v = (form.scope[f.key] || '').trim();
      if (v) scope[f.key] = v;
    }

    setSaving(true);
    try {
      const body = {
        title: form.title.trim(),
        message: form.message.trim() || undefined,
        forecast: form.forecast.trim() || undefined,
        connection_id: form.connection_id,
        comm_mode: form.comm_mode,
        scope,
        toggles: {
          suppress_os: form.suppress_os,
          inform_forecast: form.inform_forecast,
          notify_normalization: form.notify_normalization,
        },
        auto_detect: form.auto_detect,
      };
      if (isEdit) {
        await updateIncident(id, body);
        toast.success('Incidente atualizado.');
        loadIncident();
      } else {
        const saved = await createIncident(body);
        toast.success('Incidente criado — agora resolva os afetados.');
        // Vai pra rota do incidente novo (sem recarregar) pra liberar a aba
        // Afetados e as ações de estado imediatamente.
        if (saved?.id) navigate(`/isp/incidentes/${saved.id}`, { replace: true });
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function runConfirm() {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === 'activate') {
        const res = await activateIncident(id, { confirm: true });
        const sent = res?.dispatch?.queued ?? res?.dispatch?.sent;
        toast.success(sent != null ? `Incidente ativado — ${sent} avisos aceitos pela Central para processamento.` : 'Incidente ativado.');
      } else {
        await resolveIncident(id, { confirm: true });
        toast.success('Incidente encerrado.');
      }
      setConfirm(null);
      loadIncident();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <Screen as="div" className="space-y-6">
        <PageHeader title="Carregando…" />
        <Spinner size="lg" center />
      </Screen>
    );
  }

  const st = INCIDENT_STATUS[status] || INCIDENT_STATUS.DRAFT;

  return (
    <Screen as="div" className="space-y-6">
      <PageHeader
        title={isEdit ? (incident?.title || 'Incidente') : 'Novo incidente'}
        subtitle={isEdit
          ? undefined
          : 'Delimite o escopo de rede, escreva o aviso e escolha se ele é disparado ou só informado a quem procurar.'}
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/isp/incidentes')} disabled={saving || busy}>
              Voltar
            </Button>

            {isEdit && canActivate && status !== 'ACTIVE' && (
              <Button
                variant={isProactive ? 'danger' : 'primary'}
                icon="check"
                title={isProactive
                  ? 'Ativar E DISPARAR o aviso em massa aos afetados incluídos'
                  : 'Ativar — o assistente passa a informar quem procurar'}
                disabled={busy}
                onClick={() => setConfirm({ kind: 'activate' })}
              >
                Ativar
              </Button>
            )}

            {isEdit && canActivate && status === 'ACTIVE' && (
              <Button
                variant="secondary"
                icon="check-circle"
                title="Encerrar o incidente (pode enviar o aviso de normalização)"
                disabled={busy}
                onClick={() => setConfirm({ kind: 'resolve' })}
              >
                Encerrar
              </Button>
            )}

            {isEdit && canWrite && status !== 'RESOLVED' && (
              <Button variant="primary" onClick={handleSave} loading={saving} icon="check">
                {saving ? 'Salvando…' : 'Salvar'}
              </Button>
            )}
            {!isEdit && (
              <Button variant="primary" onClick={handleSave} loading={saving} disabled={!canWrite} icon="check">
                {saving ? 'Criando…' : 'Criar incidente'}
              </Button>
            )}
          </>
        }
      />

      {isEdit && (
        <Card>
          <div style={{ padding: 16 }} className="flex flex-wrap items-center gap-3">
            <Badge tone={st.tone}>{st.label}</Badge>
            <span style={{ fontSize: 13, color: 'hsl(var(--muted-foreground))' }}>
              {incident?._count?.targets ?? 0} afetado(s) mapeado(s)
            </span>
            {isProactive && status !== 'RESOLVED' && (
              <span style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>
                Modo {form.comm_mode === 'PROACTIVE' ? 'proativo' : 'combinado'}: ativar envia mensagem de verdade aos incluídos.
              </span>
            )}
          </div>
        </Card>
      )}

      {isEdit ? <Tabs items={TABS} value={tab} onChange={setTab} /> : null}

      {(!isEdit || tab === 'info') && (
        <div className="space-y-4">
          <Card>
            <div style={{ padding: 20 }} className="space-y-4">
              <Field label="Título">
                <Input
                  value={form.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  placeholder="Manutenção programada — Bairro Centro"
                />
              </Field>

              <FormGrid columns={2}>
                <Field label="Conexão do provedor" hint="ERP que descobre quem está afetado pela rede.">
                  <Select value={form.connection_id} onChange={(e) => patch({ connection_id: e.target.value })}>
                    <option value="">Selecione…</option>
                    {connections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                <Field label="Como comunicar" hint="Proativo e combinado disparam mensagem de verdade ao ativar.">
                  <Select value={form.comm_mode} onChange={(e) => patch({ comm_mode: e.target.value })}>
                    {INCIDENT_MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </Select>
                </Field>
              </FormGrid>

              <Field label="Aviso ao cliente" hint="O texto que o cliente lê. Escreva como você falaria com ele.">
                <TextArea
                  rows={4}
                  value={form.message}
                  onChange={(e) => patch({ message: e.target.value })}
                  placeholder="Estamos com uma manutenção na região. Nossa equipe já está no local."
                />
              </Field>

              <div style={{ maxWidth: 360 }}>
                <Field label="Previsão de normalização">
                  <Input
                    value={form.forecast}
                    onChange={(e) => patch({ forecast: e.target.value })}
                    placeholder="Ex.: até 18h de hoje"
                  />
                </Field>
              </div>
            </div>
          </Card>

          <Card>
            <div style={{ padding: 20 }} className="space-y-3">
              <div>
                <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
                  Escopo na rede
                </h2>
                <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: '4px 0 0' }}>
                  Delimita quem é considerado afetado. Preencha só o que se aplica — quanto mais específico, menos gente recebe o aviso.
                </p>
              </div>
              <FormGrid columns={2}>
                {SCOPE_FIELDS.map((f) => (
                  <Field key={f.key} label={f.label}>
                    <Input
                      value={form.scope[f.key] || ''}
                      onChange={(e) => patchScope(f.key, e.target.value)}
                    />
                  </Field>
                ))}
              </FormGrid>
            </div>
          </Card>

          <Card>
            <div style={{ padding: 20 }} className="space-y-3">
              <h2 id="inc-comportamento" style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
                Comportamento do assistente
              </h2>
              {/* `variant="card"` + `columns={4}`: as 4 opções ocupam a largura
                  do card em fronteiras visíveis, em vez de empilhar. A `meta` de
                  cada uma diz QUANDO ela se aplica — antes essa condição estava
                  entre parênteses no meio do rótulo, competindo com a leitura. */}
              <CheckGroup columns={4} role="group" aria-labelledby="inc-comportamento">
                <Checkbox
                  id="inc-suppress-os"
                  variant="card"
                  label="Não abrir chamado duplicado"
                  meta="Para clientes cobertos por este incidente"
                  checked={form.suppress_os}
                  onChange={(e) => patch({ suppress_os: e.target.checked })}
                />
                <Checkbox
                  id="inc-inform-forecast"
                  variant="card"
                  label="Informar a previsão"
                  meta="O cliente ouve o prazo de normalização"
                  checked={form.inform_forecast}
                  onChange={(e) => patch({ inform_forecast: e.target.checked })}
                />
                <Checkbox
                  id="inc-notify-normalization"
                  variant="card"
                  label="Avisar quando normalizar"
                  meta="Só nos modos proativo e combinado"
                  checked={form.notify_normalization}
                  onChange={(e) => patch({ notify_normalization: e.target.checked })}
                />
                <Checkbox
                  id="inc-auto-detect"
                  variant="card"
                  label="Detectar instabilidade sozinho"
                  meta="Só sugere um rascunho — nunca ativa por conta própria"
                  checked={form.auto_detect}
                  onChange={(e) => patch({ auto_detect: e.target.checked })}
                />
              </CheckGroup>
            </div>
          </Card>
        </div>
      )}

      {isEdit && tab === 'afetados' && (
        <AfetadosTab
          incidentId={id}
          incident={incident}
          canWrite={canWrite}
          canDispatch={canDispatch}
          onChanged={loadIncident}
        />
      )}

      {/* 5 patrasques: ConfirmDialog + disclaimer na mensagem + tooltip no botão
          + loading + gate de permissão. */}
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirm}
        loading={busy}
        danger={confirm?.kind === 'activate' && isProactive}
        title={confirm?.kind === 'activate' ? 'Ativar incidente' : 'Encerrar incidente'}
        confirmLabel={confirm?.kind === 'activate' ? 'Ativar' : 'Encerrar'}
        message={
          confirm?.kind === 'activate'
            ? (isProactive
                ? `Ativar em modo ${form.comm_mode === 'PROACTIVE' ? 'proativo' : 'combinado'} DISPARA o aviso por WhatsApp aos ${incident?._count?.targets ?? 0} afetado(s) incluído(s), agora. Mensagem enviada não volta atrás. Confirma?`
                : 'O incidente fica ativo e o assistente passa a informar os clientes que procurarem. Nenhuma mensagem é disparada. Confirma?')
            : 'O incidente será encerrado. Se o aviso de normalização estiver ligado (modos proativo e combinado), ele é enviado agora. Confirma?'
        }
      />
    </Screen>
  );
}
