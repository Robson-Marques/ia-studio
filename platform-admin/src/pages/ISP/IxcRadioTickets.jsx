import React, { useEffect, useState } from 'react';
import { Badge, Button, Card } from '@/components/ds';
import api, { extractErrorMessage } from '../../lib/api';
import { IxcNameSelect } from './IxcStructureSync';

export default function IxcRadioTickets({ connectionId, canWrite }) {
  const [config, setConfig] = useState(null);
  const [structure, setStructure] = useState(null);
  const [form, setForm] = useState({ assunto_id: '', setor_id: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = '/isp/structure/ixc/tickets/config/' + encodeURIComponent(connectionId);
  useEffect(() => {
    let live = true;
    async function load(initial = false) {
      try {
        const [{ data }, { data: structureData }] = await Promise.all([
          api.get(path), api.get('/isp/structure/ixc/config/' + encodeURIComponent(connectionId)),
        ]);
        if (!live) return;
        setStructure(structureData.config);
        setConfig(data.config);
        if (initial && data.config) setForm({ assunto_id: data.config.assunto_id || '', setor_id: data.config.setor_id || '' });
      } catch (err) { if (live) setError(extractErrorMessage(err, 'Falha ao consultar chamados IXC.')); }
    }
    void load(true);
    const timer = window.setInterval(() => { void load(); }, 20000);
    return () => { live = false; window.clearInterval(timer); };
  }, [path]);
  async function toggle(saveSettings = false) {
    setBusy(true); setError('');
    try {
      const { data } = await api.put(path, { ...form, enabled: saveSettings ? true : !config?.enabled });
      setConfig(data.config);
    } catch (err) { setError(extractErrorMessage(err, 'Falha ao alterar a automação.')); }
    finally { setBusy(false); }
  }
  async function retry(ticketId) {
    if (!window.confirm('Você verificou no IXC se o chamado já existe? Se não existir, o sistema poderá tentar criá-lo novamente.')) return;
    setBusy(true); setError('');
    try {
      const { data } = await api.post('/isp/structure/ixc/tickets/retry/' + encodeURIComponent(connectionId) + '/' + encodeURIComponent(ticketId), { confirmed: true });
      setConfig(data.config);
    } catch (err) { setError(extractErrorMessage(err, 'Falha ao verificar a tentativa.')); }
    finally { setBusy(false); }
  }
  return <Card><div className="space-y-4 p-5">
    <div className="flex items-center gap-3"><h2 className="font-semibold">Ordens de serviço estruturais no IXC</h2>
      <Badge tone={config?.enabled ? 'success' : 'neutral'}>{config?.enabled ? 'Ativa' : 'Desativada'}</Badge></div>
    <p className="text-sm text-muted-foreground">Abre uma OS de estrutura própria diretamente no IXC. A normalização e as novas quedas são registradas na mesma OS enquanto estiver aberta. O encerramento é manual.</p>
    <div className="grid gap-3 md:grid-cols-2">
      <IxcNameSelect connectionId={structure?.ixc_id} kind="assuntos" label="Assunto estrutural IXC" value={form.assunto_id}
        disabled={!canWrite || busy || (config?.enabled && !!config?.setor_id)} onChange={(v) => setForm((f) => ({ ...f, assunto_id: v }))} />
      <IxcNameSelect connectionId={structure?.ixc_id} kind="os_setores" label="Setor de OS IXC" value={form.setor_id}
        disabled={!canWrite || busy || (config?.enabled && !!config?.setor_id)} onChange={(v) => setForm((f) => ({ ...f, setor_id: v }))} />
    </div>
    {canWrite && config?.enabled && !config.setor_id && <Button disabled={busy || !form.assunto_id || !form.setor_id} onClick={() => toggle(true)}>Salvar configuração de OS</Button>}
    {canWrite && <Button onClick={() => toggle()} disabled={busy || !config || (!config.enabled && (!structure?.enabled || !form.assunto_id || !form.setor_id))}>
      {config?.enabled ? 'Desativar abertura automática' : 'Ativar abertura automática'}</Button>}
    {config?.last_run_at && <p className="text-sm">Última execução {new Date(config.last_run_at).toLocaleString('pt-BR')}</p>}
    {(error || config?.last_error) && <p role="alert" className="text-sm text-red-500">{error || config.last_error}</p>}
    {config?.pending?.map((p) => <div key={p.id} className="space-y-2 rounded border p-3 text-sm">
      <p>Criação sem confirmação · equipamento {p.device_id} · {new Date(p.os_create_attempt_at || p.create_attempt_at).toLocaleString('pt-BR')}</p>
      {canWrite && <Button variant="secondary" disabled={busy || Date.now() - new Date(p.os_create_attempt_at || p.create_attempt_at).getTime() < 300000}
        onClick={() => retry(p.id)}>Verificar no IXC e liberar tentativa</Button>}
    </div>)}
  </div></Card>;
}
