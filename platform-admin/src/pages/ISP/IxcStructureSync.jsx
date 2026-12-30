import React, { useEffect, useState } from 'react';
import { Badge, Button, Card, Field, Input, Select } from '@/components/ds';
import api, { extractErrorMessage } from '../../lib/api';

export function IxcNameSelect({ connectionId, kind, label, value, disabled, onChange }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [options, setOptions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setSelected(null);
    if (!connectionId || !value) return undefined;
    let live = true;
    api.get('/isp/structure/ixc/options/' + encodeURIComponent(connectionId) + '/' + kind, { params: { selected: value } })
      .then(({ data }) => { if (live) setSelected(data.options[0] || null); })
      .catch((err) => { if (live) setError(extractErrorMessage(err, 'Falha ao consultar o cadastro selecionado.')); });
    return () => { live = false; };
  }, [connectionId, kind, value]);
  useEffect(() => {
    setOptions([]); setMore(false); setPage(1); setSearch(''); setError('');
  }, [connectionId, kind]);
  useEffect(() => {
    if (!connectionId) return undefined;
    let live = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      api.get('/isp/structure/ixc/options/' + encodeURIComponent(connectionId) + '/' + kind,
        { params: { q: search, page } })
        .then(({ data }) => {
          if (!live) return;
          setOptions((old) => page === 1 ? data.options : [...new Map([...old, ...data.options].map((o) => [o.id, o])).values()]);
          setMore(data.has_more); setError('');
        }).catch((err) => { if (live) setError(extractErrorMessage(err, 'Falha ao buscar cadastros no IXC.')); })
        .finally(() => { if (live) setLoading(false); });
    }, 250);
    return () => { live = false; window.clearTimeout(timer); };
  }, [connectionId, kind, search, page]);
  const choices = selected && !options.some((o) => o.id === selected.id) ? [selected, ...options] : options;
  return <Field label={label}>
    <Input aria-label={'Buscar ' + label} placeholder={'Buscar ' + label.toLowerCase() + ' pelo nome'}
      value={search} disabled={disabled || !connectionId}
      onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
    <Select aria-label={label} value={value || ''} placeholder="Selecione pelo nome" disabled={disabled || !connectionId}
      onChange={(e) => onChange(e.target.value)}>
      {choices.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </Select>
    {loading && <span className="text-xs text-muted-foreground">Buscando…</span>}
    {more && !loading && !disabled && <Button variant="secondary" onClick={() => setPage((p) => p + 1)}>Carregar mais</Button>}
    {error && <span role="alert" className="text-xs text-red-500">{error}</span>}
  </Field>;
}

export default function IxcStructureSync({ connectionId, canWrite }) {
  const [options, setOptions] = useState([]);
  const [form, setForm] = useState({ ixc_id: '', filial_id: '', cidade_id: '' });
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = encodeURIComponent(connectionId);
  const base = '/isp/structure/ixc';

  useEffect(() => {
    let live = true;
    async function load(initial = false) {
      try {
        const { data } = await api.get(base + '/config/' + id);
        if (!live) return;
        setStatus(data.config);
        if (initial && data.config) setForm({
          ixc_id: data.config.ixc_id, filial_id: data.config.filial_id, cidade_id: data.config.cidade_id,
        });
      } catch (err) { if (live) setError(extractErrorMessage(err, 'Falha ao consultar o estado da integração.')); }
    }
    api.get(base + '/connections').then(({ data }) => {
      if (!live) return;
      setOptions(data);
      if (data.length === 1) setForm((old) => ({ ...old, ixc_id: old.ixc_id || data[0].id }));
    }).catch((err) => { if (live) setError(extractErrorMessage(err, 'Falha ao carregar conexões IXC.')); });
    void load(true);
    const timer = window.setInterval(() => { void load(); }, 15000);
    return () => { live = false; window.clearInterval(timer); };
  }, [id]);

  function change(key, value) { setForm((old) => ({ ...old, [key]: value })); }
  async function toggle() {
    setBusy(true); setError('');
    try {
      const enabled = !status?.enabled;
      const values = enabled ? form : {
        ixc_id: status.ixc_id, filial_id: status.filial_id, cidade_id: status.cidade_id,
      };
      const { data } = await api.put(base + '/config/' + id, { ...values, enabled });
      setStatus(data.config);
    } catch (err) { setError(extractErrorMessage(err, 'Falha ao alterar a integração.')); }
    finally { setBusy(false); }
  }
  const result = status?.last_result;
  return <Card><div className="space-y-4 p-5">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="font-semibold">Sincronização automática UISP → IXC</h2>
      <Badge tone={status?.enabled ? 'success' : 'neutral'}>{status?.enabled ? 'Ativa' : 'Desativada'}</Badge>
    </div>
    <p className="text-sm text-muted-foreground">Ao ativar, o sistema vincula ou cadastra os sites como estruturas próprias no IXC. A cada 5 minutos confirma os vínculos e inativa estruturas de sites removidos após duas coletas válidas. O histórico permanece no IXC.</p>
    <div className="grid gap-3 md:grid-cols-3">
      <Field label="Conexão IXC"><Select value={form.ixc_id} placeholder="Selecione uma conexão" disabled={!canWrite || busy || status?.enabled}
        onChange={(e) => setForm({ ixc_id: e.target.value, filial_id: '', cidade_id: '' })}>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </Select></Field>
      <IxcNameSelect connectionId={form.ixc_id} kind="filiais" label="Filial IXC" value={form.filial_id}
        disabled={!canWrite || busy || status?.enabled} onChange={(v) => change('filial_id', v)} />
      <IxcNameSelect connectionId={form.ixc_id} kind="cidades" label="Cidade padrão IXC" value={form.cidade_id}
        disabled={!canWrite || busy || status?.enabled} onChange={(v) => change('cidade_id', v)} />
    </div>
    {canWrite && <Button disabled={busy || (!status?.enabled && (!form.ixc_id || !form.filial_id || !form.cidade_id))}
      onClick={toggle}>{status?.enabled ? 'Desativar sincronização' : 'Ativar e sincronizar'}</Button>}
    {status?.running && <p className="text-sm" role="status">Varredura em execução.</p>}
    {status?.last_run_at && <p className="text-sm">Última execução {new Date(status.last_run_at).toLocaleString('pt-BR')}</p>}
    {result && <p className="text-sm">{result.created ?? 0} criadas · {result.confirmed ?? 0} confirmadas · {result.inactivated ?? 0} inativadas · {result.waiting ?? 0} aguardando</p>}
    {status?.last_error && <p role="alert" className="text-sm text-red-500">{status.last_error}</p>}
    {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
  </div></Card>;
}
