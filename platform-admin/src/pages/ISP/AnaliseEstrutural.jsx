import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Field, Input, PageHeader, Screen, Select, Spinner, Tabs, useToast } from '@/components/ds';
import { usePermissions } from '../../hooks/usePermissions';
import api, { extractErrorMessage } from '../../lib/api';
import IxcStructureSync from './IxcStructureSync';
import IxcRadioTickets from './IxcRadioTickets';
import WhatsappRadioGroups from './WhatsappRadioGroups';

const STATES = {
  online: ['Online', 'success'], offline: ['Offline', 'danger'],
  inactive: ['Inativo', 'neutral'], unknown: ['Desconhecido', 'neutral'],
};

function StateBadge({ state }) {
  const [label, tone] = STATES[state] || STATES.unknown;
  return <Badge tone={tone}>{label}</Badge>;
}

function uptimeLabel(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}min ${s % 60}s`;
}

function DeviceDiagnostics({ connectionId, device }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const isAp = device.role?.toLowerCase() === 'ap' || device.is_ap;
  async function consult() {
    setLoading(true); setError('');
    try {
      const { data } = await api.get(`/isp/structure/devices/${encodeURIComponent(connectionId)}/${encodeURIComponent(device.id)}/diagnostics`,
        { params: { stations: isAp ? 'true' : 'false' } });
      setResult(data);
    } catch (err) { setError(extractErrorMessage(err, 'Falha ao consultar o UISP.')); }
    finally { setLoading(false); }
  }
  return <div className="w-full space-y-2 text-sm">
    <Button variant="secondary" disabled={loading} onClick={consult}>{loading ? 'Consultando…' : 'Consultar latência' + (isAp ? ' e clientes' : '')}</Button>
    {error && <p role="alert">{error}</p>}
    {result && <div className="space-y-1 text-muted-foreground">
      <p>{result.latency ? `Ping UISP · ${result.latency.ms} ms · ${new Date(result.latency.at).toLocaleString('pt-BR')}` :
        result.latencyAvailable ? 'Sem amostra recente de ping no UISP.' : 'Estatística de ping indisponível.'}</p>
      {isAp && (result.stations === null ? <p>Lista de clientes indisponível no UISP.</p> : <>
        <p>Clientes conectados informados pelo UISP</p>
        {result.stations.length ? <ul className="list-disc pl-5">{result.stations.map((s, i) => <li key={i}>
          {s.name}{s.latencyMs != null ? ` · enlace ${s.latencyMs} ms` : ''}</li>)}</ul> : <p>Nenhum cliente conectado informado.</p>}
      </>)}
    </div>}
  </div>;
}

function DeviceList({ devices, topology, connectionId }) {
  const [page, setPage] = useState(1);
  const size = 20;
  if (!devices.length) return <p className="text-sm text-muted-foreground">Nenhum equipamento associado.</p>;
  return <div className="space-y-2">{devices.slice((page - 1) * size, page * size).map((device) => (
    <div key={device.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-2">
      <div><strong>{device.name}</strong><div className="text-sm text-muted-foreground">{[device.model, device.type, ...device.tags].filter(Boolean).join(' · ')}</div></div>
      <div className="text-xs text-muted-foreground">UISP overview: {device.overview_status || 'sem valor'} · identificação: {device.identification_status || 'sem valor'}</div>
      <div className="w-full text-sm text-muted-foreground">
        {device.metrics?.uptime != null && <>Uptime · {uptimeLabel(device.metrics.uptime)} · </>}
        {device.metrics?.power != null && <>Alimentação UISP · {device.metrics.power} · </>}
        {device.metrics?.runningOnBattery != null && <>Em bateria · {device.metrics.runningOnBattery ? 'Sim' : 'Não'} · </>}
        {device.metrics?.voltage != null && <>Entrada · {device.metrics.voltage} V · </>}
        {(device.metrics?.ports || []).map((p) => <span key={p.name}>{p.name} · {p.mbps} Mbps {p.duplex.toUpperCase()} · </span>)}
        {topology?.devices?.[device.id]?.neighbors?.length > 0 && <>Conexões · {topology.devices[device.id].neighbors.join(', ')}</>}
        {topology?.devices?.[device.id]?.path?.length > 1 && <div>Caminho provável · {topology.devices[device.id].path.join(' → ')}</div>}
        {topology?.devices?.[device.id]?.ambiguous && <div>Há caminhos de mesmo comprimento. Origem indeterminada.</div>}
      </div>
      <StateBadge state={device.state} />
      <DeviceDiagnostics connectionId={connectionId} device={device} />
    </div>
  ))}
    {devices.length > size && <div className="flex items-center gap-3 pt-2">
      <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
      <span className="text-sm">{page} de {Math.ceil(devices.length / size)}</span>
      <Button variant="secondary" disabled={page * size >= devices.length} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
    </div>}
  </div>;
}

function TopologyReport({ analysis }) {
  const [page, setPage] = useState(1);
  const topology = analysis.topology;
  const names = new Map([...(analysis.sites || []).map((s) => ['s:' + s.id, s.name]),
    ...[...(analysis.sites || []).flatMap((s) => s.devices), ...(analysis.unassigned || [])].map((d) => ['d:' + d.id, d.name])]);
  const links = topology?.links || [];
  return <Card><div className="space-y-3 p-5">
    <h2 className="font-semibold">Topologia UISP</h2>
    {!topology?.available ? <p className="text-sm">O UISP não retornou os enlaces nesta coleta.</p> : <>
      <p className="text-sm text-muted-foreground">{links.length} enlaces informados pelo UISP. Caminhos são estimados a partir dos gateways identificados.</p>
      {links.slice((page - 1) * 20, page * 20).map((link) => <div key={link.id} className="border-b py-2 text-sm">
        {names.get(link.from) || link.from} ↔ {names.get(link.to) || link.to} · {link.type} · {link.state}
      </div>)}
      {links.length > 20 && <div className="flex items-center gap-3">
        <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
        <span>{page} de {Math.ceil(links.length / 20)}</span>
        <Button variant="secondary" disabled={page * 20 >= links.length} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
      </div>}
    </>}
  </div></Card>;
}

function RadioIncidents({ connectionId, canSync }) {
  const [dashboard, setDashboard] = useState(null);
  const [filter, setFilter] = useState('OPEN');
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (!connectionId) return undefined;
    let alive = true;
    async function refresh() {
      try {
        const { data } = await api.get(`/isp/structure/monitor/${encodeURIComponent(connectionId)}`, { params: { ...(filter ? { status: filter } : {}), page } });
        if (alive) { setDashboard(data); setError(''); }
      } catch (err) { if (alive) setError(extractErrorMessage(err, 'Falha ao carregar incidentes.')); }
    }
    setDashboard(null);
    void refresh();
    const timer = window.setInterval(refresh, 20000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [connectionId, filter, revision, page]);

  async function sync() {
    setSyncing(true);
    try {
      await api.post(`/isp/structure/sync/${encodeURIComponent(connectionId)}`);
      setRevision((v) => v + 1);
    } catch (err) { setError(extractErrorMessage(err, 'Falha na sincronização UISP.')); }
    finally { setSyncing(false); }
  }
  async function processTickets() {
    setSyncing(true); setError('');
    try {
      await api.post('/isp/structure/ixc/tickets/process/' + encodeURIComponent(connectionId));
      setRevision((v) => v + 1);
    } catch (err) { setError(extractErrorMessage(err, 'Falha ao reprocessar chamados IXC.')); }
    finally { setSyncing(false); }
  }
  async function closeIncident(incident) {
    if (!window.confirm('Encerrar este incidente local sem confirmar a normalização pelo UISP? A OS no IXC não será alterada.')) return;
    setSyncing(true); setError('');
    try {
      await api.post(`/isp/structure/monitor/${encodeURIComponent(connectionId)}/incidents/${encodeURIComponent(incident.id)}/close`, { confirmed: true });
      setRevision((v) => v + 1);
    } catch (err) { setError(extractErrorMessage(err, 'Falha ao encerrar o incidente local.')); }
    finally { setSyncing(false); }
  }
  const date = (value) => value ? new Date(value).toLocaleString('pt-BR') : 'Ainda não realizada';
  return <Card><div className="space-y-4 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold">Incidentes automáticos de rádio</h2>
        <p className="text-sm text-muted-foreground">Monitoramento dos equipamentos do NMS a cada minuto. O retorno online resolve o incidente local. A OS IXC permanece aberta.</p></div>
      {canSync && <Button variant="secondary" loading={syncing} disabled={syncing} onClick={sync}>Sincronizar agora</Button>}
    </div>
    {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
    {dashboard && <>
      <p className="text-sm text-muted-foreground">Última coleta bem-sucedida: {date(dashboard.monitor?.last_success_at)}</p>
      {dashboard.ticket_config?.ticket_last_error && <p role="alert" className="text-sm text-red-500">IXC: {dashboard.ticket_config.ticket_last_error}</p>}
      {!dashboard.ticket_config?.tickets_enabled && <p className="text-sm">A abertura automática de chamados IXC está desativada.</p>}
      {canSync && dashboard.ticket_config?.tickets_enabled && <Button variant="secondary" disabled={syncing} onClick={processTickets}>Reprocessar chamados IXC</Button>}
      {dashboard.monitor?.last_counts && <p className="text-sm">{dashboard.monitor.last_counts.total} equipamentos monitorados · {dashboard.monitor.last_counts.online} online · {dashboard.monitor.last_counts.offline} offline · {dashboard.monitor.last_counts.inactive ?? 0} inativos · {dashboard.monitor.last_counts.unknown ?? 0} desconhecidos</p>}
      {dashboard.monitor?.last_error && <p role="alert" className="text-sm text-red-500">Última falha: {dashboard.monitor.last_error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone="danger">{dashboard.open_count} abertos</Badge><Badge tone="success">{dashboard.resolved_count} resolvidos</Badge>
        <Select aria-label="Filtrar incidentes" value={filter || 'ALL'} onChange={(e) => { setFilter(e.target.value === 'ALL' ? '' : e.target.value); setPage(1); }}>
          <option value="ALL">Todos</option><option value="OPEN">Abertos</option><option value="RESOLVED">Resolvidos</option>
        </Select>
      </div>
      {!dashboard.incidents.length && <p className="text-sm">Nenhum incidente nesta seleção.</p>}
      {dashboard.incidents.map((incident) => <details key={incident.id} className="border-b py-3">
        <summary className="cursor-pointer"><strong>{incident.device_name}</strong>{' '}
          {incident.kind === 'POP' && <Badge tone="danger">Site inteiro</Badge>}{' '}
          {incident.kind === 'AP' && <Badge tone="neutral">AP</Badge>}{' '}
          <Badge tone={incident.status === 'OPEN' ? 'danger' : 'success'}>{incident.status === 'OPEN' ? 'Aberto' : 'Resolvido'}</Badge>
          <span className="ml-2 text-sm text-muted-foreground">{incident.site_name || 'Sem site associado'}</span>
        </summary>
        <div className="space-y-1 pt-2 text-sm">
          <p>{incident.model}</p><p>Offline detectado em {date(incident.opened_at)}</p>
          {incident.status === 'OPEN' && <p className="text-sm text-muted-foreground">
            Último estado UISP · {{ online: 'Online', offline: 'Offline', inactive: 'Inativo', unknown: 'Desconhecido', missing: 'Não retornado' }[incident.last_observed_state] || 'Não informado'}
          </p>}
          {incident.status === 'OPEN' && <p>Último offline observado em {date(incident.last_seen_at)}</p>}
          {incident.resolved_at && <p>{incident.last_observed_state === 'online' ? 'Online detectado em ' :
            ['missing', 'inactive'].includes(incident.last_observed_state) ? 'Encerrado administrativamente em ' : 'Encerrado em '}{date(incident.resolved_at)}</p>}
          {canSync && incident.status === 'OPEN' && ['missing', 'inactive', 'unknown'].includes(incident.last_observed_state) &&
            <Button variant="secondary" disabled={syncing} onClick={() => closeIncident(incident)}>Encerrar incidente local</Button>}
          {incident.status === 'OPEN' && !incident.alert_episode?.ticket?.ixc_os_id && !incident.ticket_occurrence?.ticket?.ixc_os_id && <p>
            {incident.last_observed_state === 'missing' ? 'Equipamento não retornado na última coleta. Confira o vínculo e o ID no UISP.' :
              incident.last_observed_state === 'unknown' ? 'Estado atual desconhecido. Aguardando confirmação do UISP.' :
              incident.last_observed_state === 'inactive' ? 'Equipamento inativo no UISP.' :
              incident.ticket_suppressed ? 'Queda agrupada no chamado do POP.' :
              incident.kind === 'LEGACY' ? 'Incidente antigo aguardando identificação na coleta.' :
              'Sem chamado IXC confirmado. Confira a configuração e o diagnóstico IXC acima.'}
          </p>}
          {incident.alert_episode?.ticket?.ixc_os_id ? <p>OS IXC #{incident.alert_episode.ticket.ixc_os_id} · {incident.alert_episode.ticket.closed_at ? 'Encerramento identificado' : 'Acompanhamento no IXC'} · {incident.alert_episode.occurrence_count} ocorrência(s) no episódio</p>
            : incident.ticket_occurrence?.ticket?.ixc_os_id ? <p>OS IXC #{incident.ticket_occurrence.ticket.ixc_os_id} · {incident.ticket_occurrence.ticket.closed_at ? 'Encerramento identificado' : 'Acompanhamento no IXC'}</p>
            : incident.ticket_occurrence?.ticket?.ixc_ticket_id && <p>Atendimento IXC #{incident.ticket_occurrence.ticket.ixc_ticket_id}</p>}
        </div>
      </details>)}
      <div className="flex items-center gap-3"><Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
        <span className="text-sm">Página {page}</span>
        <Button variant="secondary" disabled={page * dashboard.page_size >= (filter === 'OPEN' ? dashboard.open_count : filter === 'RESOLVED' ? dashboard.resolved_count : dashboard.open_count + dashboard.resolved_count)} onClick={() => setPage((p) => p + 1)}>Próxima</Button></div>
    </>}
  </div></Card>;
}

export default function AnaliseEstrutural() {
  const toast = useToast();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const [connections, setConnections] = useState([]);
  const [uisp, setUisp] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState(false);
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const [offlineOnly, setOfflineOnly] = useState(false);
  const [tab, setTab] = useState('report');
  const [revision, setRevision] = useState(0);
  const [reportError, setReportError] = useState('');
  const [sitePage, setSitePage] = useState(1);
  const [unassignedPage, setUnassignedPage] = useState(1);
  const pageSize = 20;
  const canWrite = can('isp.incidents.write');

  useEffect(() => {
    let alive = true;
    api.get('/isp/structure/connections').then(({ data }) => {
      if (!alive) return;
      setConnections(data);
      const radios = data.filter((c) => c.provider_key === 'uisp');
      if (radios.length === 1) setUisp(radios[0].id);
    }).catch((error) => { if (alive) toast.error(extractErrorMessage(error, 'Erro ao carregar conexões.')); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!uisp || tab !== 'report') { setCollecting(false); return undefined; }
    let live = true;
    setCollecting(true); setReportError('');
    api.get('/isp/structure/' + encodeURIComponent(uisp))
      .then(({ data }) => { if (live) setAnalysis(data); })
      .catch((err) => { if (live) setReportError(extractErrorMessage(err, 'Falha ao consultar UISP.')); })
      .finally(() => { if (live) setCollecting(false); });
    return () => { live = false; };
  }, [uisp, tab, revision]);

  useEffect(() => { setSitePage(1); }, [search, tag, offlineOnly, analysis]);
  useEffect(() => { setUnassignedPage(1); }, [analysis]);

  const tags = useMemo(() => [...new Set((analysis?.sites || []).flatMap((s) => [
    ...s.tags, ...s.devices.flatMap((d) => d.tags),
  ]).concat((analysis?.unassigned || []).flatMap((d) => d.tags)))].sort(), [analysis]);
  const sites = useMemo(() => (analysis?.sites || []).filter((s) => {
    const text = [s.name, s.id, ...s.tags, ...s.devices.flatMap((d) => [d.name, d.model, ...d.tags])].join(' ').toLowerCase();
    return (!search || text.includes(search.toLowerCase())) &&
      (!tag || s.tags.includes(tag) || s.devices.some((d) => d.tags.includes(tag))) &&
      (!offlineOnly || s.state === 'offline' || s.devices.some((d) => d.state === 'offline'));
  }), [analysis, search, tag, offlineOnly]);

  return <Screen as="div" className="space-y-4">
    <PageHeader title="Análise estrutural" subtitle="Rede de rádio UISP · sites, equipamentos e estados de conectividade." />
    <div className="max-w-md">
      <Field label="Conexão UISP"><Select value={uisp} placeholder="Selecione uma conexão" disabled={loading} onChange={(e) => { setUisp(e.target.value); setAnalysis(null); setReportError(''); }}>
        {connections.filter((c) => c.provider_key === 'uisp').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select></Field>
      {!loading && !connections.some((c) => c.provider_key === 'uisp') && <p className="text-sm">Cadastre a URL do servidor e o token da API UISP em Integrações → Conexões.</p>}
    </div>
    <Tabs items={[{ id: 'report', label: 'Relatório da rede' }, { id: 'incidents', label: 'Incidentes' },
      { id: 'settings', label: 'Configurações' }]} value={tab} onChange={setTab} />
    {uisp && tab === 'incidents' && <RadioIncidents key={uisp} connectionId={uisp} canSync={canWrite} />}
    {tab === 'settings' && <div className="space-y-4">
      {uisp && <IxcStructureSync key={'ixc-' + uisp} connectionId={uisp} canWrite={canWrite} />}
      {uisp && <IxcRadioTickets key={'tickets-' + uisp} connectionId={uisp} canWrite={canWrite} />}
      {uisp && <WhatsappRadioGroups key={'groups-' + uisp} connectionId={uisp} canWrite={canWrite} />}
      {can('integrations.connections.write') && <Card><div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div><h2 className="font-semibold">Conexões de integração</h2><p className="text-sm text-muted-foreground">Cadastrar acesso aos servidores UISP e IXC.</p></div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => navigate('/integracoes/conexoes/nova?provider=uisp')}>Configurar API UISP</Button>
          <Button variant="secondary" onClick={() => navigate('/integracoes/conexoes/nova?provider=ixc')}>Configurar API IXC</Button>
        </div>
      </div></Card>}
    </div>}
    {loading && <Spinner center />}
    {tab === 'report' && uisp && <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-muted-foreground">{analysis ? 'Última coleta ' + new Date(analysis.collected_at).toLocaleString('pt-BR') : 'Relatório UISP'}</span>
      <Button variant="secondary" disabled={collecting} loading={collecting} onClick={() => setRevision((v) => v + 1)}>Atualizar relatório</Button>
    </div>}
    {tab === 'report' && reportError && <p role="alert" className="text-sm text-red-500">{reportError}</p>}
    {tab === 'report' && collecting && !analysis && <Spinner center />}
    {tab === 'report' && analysis && <>
      <Card><div className="space-y-3 p-5">
        <h2 className="font-semibold">Resumo da coleta</h2>
        <p className="text-sm text-muted-foreground">Consultado em {new Date(analysis.collected_at).toLocaleString('pt-BR')}</p>
        <div className="flex flex-wrap gap-4">
          {[[analysis.counts.sites, 'Sites'], [analysis.counts.sites_offline, 'Sites offline'], [analysis.counts.devices, 'Equipamentos'],
            [analysis.counts.online, 'Online'], [analysis.counts.offline, 'Offline'], [analysis.counts.inactive, 'Inativos'], [analysis.counts.unknown, 'Desconhecidos']].map(([n, label]) =>
            <div key={label}><div className="text-xl font-semibold">{n}</div><div className="text-sm">{label}</div></div>)}
        </div>
        {!analysis.tags_available && <p className="text-sm text-muted-foreground">A resposta UISP não forneceu tags nesta coleta.</p>}
      </div></Card>
      <TopologyReport key={analysis.collected_at} analysis={analysis} />
      <Card><div className="space-y-4 p-5">
        <div className="flex flex-wrap gap-3">
          <Field label="Buscar site ou equipamento"><Input value={search} onChange={(e) => setSearch(e.target.value)} /></Field>
          <Field label="Tag"><Select value={tag ? 'tag:' + tag : 'ALL'} onChange={(e) => setTag(e.target.value === 'ALL' ? '' : e.target.value.slice(4))}>
            <option value="ALL">Todas</option>{tags.map((t) => <option key={t} value={'tag:' + t}>{t}</option>)}</Select></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={offlineOnly} onChange={(e) => setOfflineOnly(e.target.checked)} /> Apenas sites com estado offline</label>
        {!sites.length && <p>Nenhum site encontrado para estes filtros.</p>}
        {sites.slice((sitePage - 1) * pageSize, sitePage * pageSize).map((site) => <details key={site.id} className="rounded border p-3">
          <summary className="cursor-pointer"><strong>{site.name}</strong> · {site.devices.length} equipamentos · {site.devices.filter((d) => d.state === 'offline').length} offline · {site.devices.filter((d) => d.state === 'unknown').length} desconhecidos · Site {' '}<StateBadge state={site.state} /></summary>
          <div className="space-y-3 pt-3">
            <p className="text-sm text-muted-foreground">{[site.type, ...site.tags].filter(Boolean).join(' · ')}{site.parent_id ? ` · Site pai: ${site.parent_id}` : ''}</p>
            <p className="text-sm">Endereço · {site.address || 'Não informado pelo UISP'}</p>
            <p className="text-sm">Coordenadas · {site.latitude ?? 'Sem latitude'}, {site.longitude ?? 'sem longitude'}</p>
            <DeviceList devices={site.devices} topology={analysis.topology} connectionId={uisp} />
          </div>
        </details>)}
        {sites.length > pageSize && <div className="flex items-center gap-3">
          <Button variant="secondary" disabled={sitePage <= 1} onClick={() => setSitePage((p) => p - 1)}>Anterior</Button>
          <span className="text-sm">Página {sitePage} de {Math.ceil(sites.length / pageSize)}</span>
          <Button variant="secondary" disabled={sitePage * pageSize >= sites.length} onClick={() => setSitePage((p) => p + 1)}>Próxima</Button>
        </div>}
        {analysis.unassigned.length > 0 && <details className="rounded border p-3">
          <summary className="cursor-pointer">Sem site associado · {analysis.unassigned.length}</summary>
          <DeviceList devices={analysis.unassigned.slice((unassignedPage - 1) * pageSize, unassignedPage * pageSize)} topology={analysis.topology} connectionId={uisp} />
          {analysis.unassigned.length > pageSize && <div className="flex items-center gap-3 pt-3">
            <Button variant="secondary" disabled={unassignedPage <= 1} onClick={() => setUnassignedPage((p) => p - 1)}>Anterior</Button>
            <span className="text-sm">Página {unassignedPage}</span>
            <Button variant="secondary" disabled={unassignedPage * pageSize >= analysis.unassigned.length} onClick={() => setUnassignedPage((p) => p + 1)}>Próxima</Button>
          </div>}
        </details>}
      </div></Card>
    </>}
  </Screen>;
}
