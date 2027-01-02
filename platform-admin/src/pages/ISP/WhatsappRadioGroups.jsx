import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, Select } from '@/components/ds';
import api, { extractErrorMessage } from '../../lib/api';

export default function WhatsappRadioGroups({ connectionId, canWrite }) {
  const base = '/isp/structure/whatsapp';
  const id = encodeURIComponent(connectionId);
  const [connections, setConnections] = useState([]);
  const [whatsapp, setWhatsapp] = useState('');
  const [groups, setGroups] = useState([]);
  const [group, setGroup] = useState('');
  const [invite, setInvite] = useState('');
  const [resolvedInvite, setResolvedInvite] = useState('');
  const [manualId, setManualId] = useState('');
  const [manualName, setManualName] = useState('');
  const [manual, setManual] = useState(false);
  const [data, setData] = useState({ routes: [], events: [] });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [groupStatus, setGroupStatus] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => api.get(base + '/routes/' + id).then((r) => { if (live) setData(r.data); })
      .catch((e) => { if (live) setError(extractErrorMessage(e, 'Falha ao consultar avisos.')); });
    void load();
    if (canWrite) api.get(base + '/connections').then((r) => {
      if (live) setConnections(r.data);
    }).catch((e) => { if (live) setError(extractErrorMessage(e, 'Falha ao consultar conexões.')); });
    const timer = window.setInterval(load, 20000);
    return () => { live = false; window.clearInterval(timer); };
  }, [id, canWrite]);
  useEffect(() => {
    setGroups([]); setGroup(''); setInvite(''); setResolvedInvite(''); setManual(false); setManualId(''); setManualName(''); setGroupStatus('');
    if (!whatsapp) return undefined;
    let live = true;
    setBusy(true);
    api.get(base + '/groups/' + encodeURIComponent(whatsapp)).then((r) => {
      if (live) { setGroups(r.data); setError(''); setGroupStatus(r.data.length ? '' : 'O WAHA respondeu sem grupos nesta sessão.'); }
    }).catch((e) => { if (live) setError(extractErrorMessage(e, 'Falha ao consultar grupos.')); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [whatsapp]);
  async function refreshGroups() {
    if (!window.confirm('Solicitar ao WAHA uma atualização dos grupos no WhatsApp? Consultas frequentes podem atingir o limite do serviço.')) return;
    setBusy(true); setError(''); setGroupStatus(''); setGroup('');
    try {
      const r = await api.post(base + '/refresh-groups/' + encodeURIComponent(whatsapp));
      setGroups(r.data);
      setGroupStatus(r.data.length ? 'Grupos atualizados. Selecione o grupo desejado.' : 'O WAHA continua sem retornar grupos. Use o convite ou confira a sessão selecionada.');
    } catch (e) { setGroups([]); setError(extractErrorMessage(e, 'Falha ao atualizar grupos.')); }
    finally { setBusy(false); }
  }
  async function resolveInvite() {
    setBusy(true); setError(''); setResolvedInvite(''); setGroup('');
    try {
      const r = await api.post(base + '/resolve-group/' + encodeURIComponent(whatsapp), { invite });
      setGroups([r.data]); setGroup(r.data.id); setResolvedInvite(invite.trim());
    } catch (e) { setError(extractErrorMessage(e, 'Falha ao confirmar o convite.')); }
    finally { setBusy(false); }
  }
  async function save(route, enabled) {
    setBusy(true); setError('');
    try {
      const r = route
        ? await api.put(base + '/routes/' + id + '/' + encodeURIComponent(route), { enabled })
        : await api.post(base + '/routes/' + id, { whatsapp_id: whatsapp, chat_id: manual ? manualId.trim() : group,
          ...(manual ? { manual: true, group_name: manualName.trim() } : {}),
          ...(resolvedInvite && group === groups[0]?.id ? { invite: resolvedInvite } : {}) });
      setData(r.data);
      if (!route) { setGroup(''); setInvite(''); setResolvedInvite(''); setManual(false); setManualId(''); setManualName(''); }
    } catch (e) { setError(extractErrorMessage(e, 'Falha ao salvar grupo.')); }
    finally { setBusy(false); }
  }
  async function testGroup(routeId) {
    if (!window.confirm('Enviar uma mensagem de teste para este grupo WhatsApp?')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const r = await api.post(base + '/test/' + id + '/' + encodeURIComponent(routeId), { confirmed: true });
      setNotice(r.data.messageIdConfirmed
        ? 'WAHA aceitou o teste. Confira a chegada no grupo.'
        : 'WAHA respondeu ao envio sem um ID de mensagem reconhecível. Confira o grupo antes de repetir.');
    } catch (e) { setError(extractErrorMessage(e, 'Falha ao enviar teste. Confira o grupo antes de repetir.')); }
    finally { setBusy(false); }
  }
  async function retry(eventId, delivered = false) {
    if (!window.confirm(delivered ? 'Você confirmou que a mensagem chegou ao grupo?' : 'Você confirmou no grupo que esta mensagem não foi enviada? Uma nova tentativa pode duplicá-la.')) return;
    setBusy(true); setError('');
    try { const r = await api.post(base + '/retry/' + id + '/' + encodeURIComponent(eventId), { confirmed: true, delivered }); setData(r.data); }
    catch (e) { setError(extractErrorMessage(e, 'Falha ao liberar nova tentativa.')); }
    finally { setBusy(false); }
  }
  const labels = { PENDING: 'Pendente', SENDING: 'Enviando', SENT: 'Aceito pelo WhatsApp', UNCERTAIN: 'Envio incerto', CANCELED: 'Cancelado' };
  return <Card><div className="space-y-4 p-5">
    <h2 className="font-semibold">Grupos WhatsApp para avisos de rede</h2>
    <p className="text-sm text-muted-foreground">Receba a abertura da OS, resumos de mudanças relevantes a cada 60 minutos e a finalização confirmada no IXC. Cadastrar e ativar autoriza os avisos neste grupo.</p>
    {canWrite && <>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Conexão WhatsApp"><Select value={whatsapp} placeholder="Selecione a conexão" disabled={busy}
          onChange={(e) => { setBusy(false); setWhatsapp(e.target.value); }}>
          {connections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select></Field>
        <Field label="Grupo existente"><Select value={group} placeholder="Selecione o grupo" disabled={!whatsapp || busy}
          onChange={(e) => setGroup(e.target.value)}>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Select></Field>
      </div>
      {!connections.length && <p className="text-sm">Conecte um WhatsApp por QR Code em Integrações → Conexões para listar os grupos.</p>}
      {whatsapp && <div className="space-y-2">
        <Button variant="secondary" disabled={busy} onClick={refreshGroups}>Atualizar grupos no WAHA</Button>
        {groupStatus && <p className="text-sm text-muted-foreground">{groupStatus}</p>}
        <Button variant="secondary" onClick={() => { setManual(!manual); setGroup(''); setResolvedInvite(''); }}>
          {manual ? 'Usar lista de grupos' : 'Cadastrar pelo ID do grupo'}
        </Button>
        {manual ? <>
          <Field label="ID do grupo WhatsApp"><Input value={manualId} placeholder="123456789@g.us" onChange={(e) => setManualId(e.target.value)} /></Field>
          <Field label="Nome do grupo"><Input value={manualName} onChange={(e) => setManualName(e.target.value)} /></Field>
          <p className="text-sm">O ID será salvo sem consulta à lista do WAHA. Use o ID completo do grupo e teste o envio após cadastrar.</p>
        </> : <>
        <Field label="Link de convite do grupo, se a listagem falhar">
          <Input value={invite} placeholder="https://chat.whatsapp.com/..." disabled={busy}
            onChange={(e) => { setInvite(e.target.value); setResolvedInvite(''); setGroup(''); }} />
        </Field>
        <Button variant="secondary" disabled={busy || !invite.trim()} onClick={resolveInvite}>Confirmar grupo pelo link</Button>
        <p className="text-sm text-muted-foreground">O convite identifica o grupo. Após cadastrar, use Enviar teste para verificar o envio pela sessão.</p>
        </>}
      </div>}
      <Button disabled={busy || !whatsapp || (manual ? !/^\d+(?:-\d+)?@g\.us$/.test(manualId.trim()) || !manualName.trim() : !group)} onClick={() => save()}>Cadastrar e ativar grupo</Button>
    </>}
    {data.routes.map((r) => <div key={r.id} className="flex flex-wrap items-center gap-3 rounded border p-3">
      <strong>{r.group_name}</strong><Badge tone={r.enabled ? 'success' : 'neutral'}>{r.enabled ? 'Ativo' : 'Inativo'}</Badge>
      {canWrite && <Button variant="secondary" disabled={busy} onClick={() => save(r.id, !r.enabled)}>{r.enabled ? 'Desativar' : 'Ativar'}</Button>}
      {canWrite && <Button variant="secondary" disabled={busy} onClick={() => testGroup(r.id)}>Enviar teste</Button>}
    </div>)}
    {data.events.length > 0 && <details><summary className="cursor-pointer font-medium">Últimos avisos</summary>
      <div className="space-y-2 pt-2">{data.events.map((e) => <div key={e.id} className="rounded border p-3 text-sm">
        <p>{new Date(e.created_at).toLocaleString('pt-BR')} · {labels[e.status] || e.status}</p>
        <p className="whitespace-pre-line">{e.body}</p>
        {e.error && <p role="alert" className="text-red-500">{e.error}</p>}
        {canWrite && e.status === 'UNCERTAIN' && <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => retry(e.id)}>Liberar nova tentativa</Button>
          <Button variant="secondary" disabled={busy} onClick={() => retry(e.id, true)}>Confirmar enviado</Button>
        </div>}
      </div>)}</div>
    </details>}
    {data.followupErrors?.length > 0 && <div role="alert" className="space-y-1 text-sm text-red-500">
      <p>Falhas no resumo de ordens de serviço</p>
      {data.followupErrors.map((e) => <p key={e.ticket_id}>{e.last_error}</p>)}
    </div>}
    {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
    {notice && <p role="status" className="text-sm text-emerald-500">{notice}</p>}
  </div></Card>;
}
