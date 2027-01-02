import type { NetworkState } from './uisp-structure';
import { isIP } from 'net';

type Row = Record<string, unknown>;
export type EthernetPort = { name: string; mbps: number; duplex: 'full' | 'half' };
export type RadioLatency = { ms: number; at: string };
export type RadioMetrics = {
  uptime: number | null; power: string | null; batteryTime: number | null; ports: EthernetPort[];
  measuredAt?: string | null; runningOnBattery?: boolean | null; voltage?: number | null;
  latency?: RadioLatency | null;
};
export type TopologyDevice = {
  id: string; name: string; site_id: string | null; state: NetworkState; role?: string | null;
};
export type NetworkTopology = {
  available: boolean;
  links: Array<{ id: string; from: string; to: string; type: string; state: string }>;
  devices: Record<string, { neighbors: string[]; upstream: string | null; path: string[]; devicePath: string[]; ambiguous: boolean }>;
};
export type TelemetrySample = { last_state: string; last_online_at: Date | null; metrics: unknown };
export type Diagnostic = {
  before: RadioMetrics | null; after: RadioMetrics | null; before_at: string | null;
  restart: boolean | null; upstream: string | null; path: string[];
  communication_interrupted?: boolean;
};
export type HealthChange = { kind: 'RESTART' | 'ETHERNET_DEGRADED' | 'ETHERNET_RECOVERED' | 'POWER_CHANGED'; text: string };

const row = (v: unknown): Row => v && typeof v === 'object' && !Array.isArray(v) ? v as Row : {};
const str = (v: unknown) => typeof v === 'string' && v.trim() ? v.trim() : null;
const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
const idOf = (v: unknown) => str(row(v).id);

export function latestLatency(raw: unknown, now = new Date()): RadioLatency | null {
  const points = row(raw).ping;
  if (!Array.isArray(points)) return null;
  let latest: RadioLatency | null = null;
  for (const point of points) {
    const p = row(point), x = number(p.x), ms = number(p.y);
    if (x === null || ms === null) continue;
    const time = x < 100000000000 ? x * 1000 : x;
    if (time < now.getTime() - 3600000 || time > now.getTime() + 30000) continue;
    if (!latest || time > Date.parse(latest.at)) latest = { ms, at: new Date(time).toISOString() };
  }
  return latest;
}

export function latencySamples(raw: unknown, now = new Date()): RadioLatency[] {
  const points = row(raw).ping;
  if (!Array.isArray(points)) return [];
  const samples = new Map<number, number>();
  for (const point of points) {
    const p = row(point), x = number(p.x), ms = number(p.y);
    if (x === null || ms === null) continue;
    const time = x < 100000000000 ? x * 1000 : x;
    if (time >= now.getTime() - 900000 && time <= now.getTime() + 30000) samples.set(time, ms);
  }
  return [...samples].sort(([a], [b]) => a - b).map(([time, ms]) => ({ ms, at: new Date(time).toISOString() }));
}

export function connectedStations(raw: unknown): Array<{ name: string; latencyMs: number | null }> {
  const interfaces = row(raw).interfaces;
  if (!Array.isArray(interfaces)) return [];
  const stations = new Map<string, { name: string; latencyMs: number | null }>();
  for (const iface of interfaces) {
    const list = row(iface).stations;
    if (!Array.isArray(list)) continue;
    for (const value of list) {
      const station = row(value), id = row(station.deviceIdentification);
      if (station.connected !== true) continue;
      const name = [str(id.displayName), str(id.name), str(station.name)]
        .find((n) => n && !isIP(n)) ?? null;
      if (!name) continue;
      // Identificadores técnicos são usados apenas para deduplicação interna.
      const key = str(id.id) ?? str(station.mac) ?? name;
      stations.set(key, { name, latencyMs: number(station.latency) });
    }
  }
  return [...stations.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function uptimeText(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const days = Math.floor(s / 86400);
  return (days ? days + 'd ' : '') + Math.floor(s % 86400 / 3600) + 'h ' +
    Math.floor(s % 3600 / 60) + 'min ' + s % 60 + 's';
}

export function readRadioMetrics(raw: unknown): RadioMetrics | null {
  const r = row(raw), overview = row(r.overview);
  const uptime = number(overview.uptime), batteryTime = number(overview.batteryTime);
  const power = str(overview.powerStatus) ?? (number(overview.powerStatus)?.toString() ?? null);
  const runningOnBattery = typeof overview.runningOnBattery === 'boolean' ? overview.runningOnBattery : null;
  const voltage = number(overview.voltage);
  const seen = str(overview.lastSeen);
  const measuredAt = seen && Number.isFinite(Date.parse(seen)) ? new Date(seen).toISOString() : null;
  const ports: EthernetPort[] = [];
  if (Array.isArray(r.interfaces)) for (const value of r.interfaces) {
    const port = row(value), id = row(port.identification), status = row(port.status);
    const name = str(id.name), type = str(id.type)?.toLowerCase() ?? '';
    if (!name || !(['eth', 'ethernet', 'sfp'].includes(type) || /^(eth|sfp)\d/i.test(name))) continue;
    const speed = str(status.currentSpeed)?.match(/^(\d+)-(full|half)$/i);
    if (!speed || status.plugged === false) continue;
    const mbps = Number(speed[1]);
    if (mbps > 0 && Number.isSafeInteger(mbps))
      ports.push({ name, mbps, duplex: speed[2].toLowerCase() as 'full' | 'half' });
  }
  ports.sort((a, b) => a.name.localeCompare(b.name));
  return uptime === null && power === null && batteryTime === null && runningOnBattery === null && voltage === null && !ports.length
    ? null : { uptime, power, batteryTime, ports, measuredAt, runningOnBattery, voltage };
}

export function buildTopology(raw: unknown, devices: TopologyDevice[], sites: Array<{ id: string; name: string }>): NetworkTopology {
  const result: NetworkTopology = { available: Array.isArray(raw), links: [], devices: {} };
  if (!Array.isArray(raw)) return result;
  const deviceMap = new Map(devices.map((d) => [d.id, d]));
  const names = new Map([...devices.map((d) => ['d:' + d.id, d.name] as const),
    ...sites.map((s) => ['s:' + s.id, s.name] as const)]);
  const adjacency = new Map<string, Set<string>>();
  const connect = (a: string, b: string) => {
    if (a === b || !names.has(a) || !names.has(b)) return;
    if (!adjacency.has(a)) adjacency.set(a, new Set());
    if (!adjacency.has(b)) adjacency.set(b, new Set());
    adjacency.get(a)!.add(b); adjacency.get(b)!.add(a);
  };
  const endpoint = (v: unknown) => {
    const e = row(v), d = idOf(row(e.device).identification), s = idOf(row(e.site).identification);
    return d && deviceMap.has(d) ? 'd:' + d : s && names.has('s:' + s) ? 's:' + s : null;
  };
  const siteOf = (node: string) => node.startsWith('s:') ? node.slice(2) : deviceMap.get(node.slice(2))?.site_id ?? null;
  const siteAdj = new Map<string, Set<string>>();
  for (const value of raw) {
    const link = row(value), id = str(link.id), a = endpoint(link.from), b = endpoint(link.to);
    if (!id || !a || !b) continue;
    result.links.push({ id, from: a, to: b, type: str(link.type) ?? 'unknown', state: str(link.state) ?? 'unknown' });
    if (link.state === 'disabled' || link.state === 'proposed') continue;
    connect(a, b);
    const sa = siteOf(a), sb = siteOf(b);
    if (sa && sb && sa !== sb) {
      if (!siteAdj.has(sa)) siteAdj.set(sa, new Set());
      if (!siteAdj.has(sb)) siteAdj.set(sb, new Set());
      siteAdj.get(sa)!.add(sb); siteAdj.get(sb)!.add(sa);
    }
  }
  // A direção from/to de um enlace físico não prova a direção do tráfego.
  // Orienta caminhos apenas a partir de gateways identificados pelo UISP.
  const gateways = devices.filter((d) => d.role?.toLowerCase() === 'gateway');
  function paths(roots: string[], graph: Map<string, Set<string>>) {
    const paths = new Map<string, { path: string[]; count: number }>();
    const queue: string[] = [];
    for (const root of new Set(roots)) { paths.set(root, { path: [root], count: 1 }); queue.push(root); }
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i], p = paths.get(current)!;
      for (const next of graph.get(current) ?? []) {
        const old = paths.get(next);
        if (!old) { paths.set(next, { path: [...p.path, next], count: p.count }); queue.push(next); }
        else if (old.path.length === p.path.length + 1) old.count = Math.min(2, old.count + p.count);
      }
    }
    return paths;
  }
  const dp = paths(gateways.map((d) => 'd:' + d.id), adjacency);
  const sp = paths(gateways.flatMap((d) => d.site_id ? [d.site_id] : []), siteAdj);
  function reachableWithout(roots: string[], graph: Map<string, Set<string>>, target: string, excluded: string) {
    const visited = new Set(roots.filter((r) => r !== excluded)), queue = [...visited];
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      if (node === target) return true;
      for (const next of graph.get(node) ?? []) if (next !== excluded && !visited.has(next)) {
        visited.add(next); queue.push(next);
      }
    }
    return false;
  }
  const sitesById = new Map(sites.map((s) => [s.id, s.name]));
  for (const d of devices) {
    const direct = dp.get('d:' + d.id);
    const sitePath = d.site_id ? sp.get(d.site_id) : undefined;
    let path: string[] = [], ambiguous = false, upstream: string | null = null;
    if (direct && direct.path.length > 1) {
      ambiguous = direct.count > 1;
      if (!ambiguous) {
        path = direct.path.map((n) => names.get(n) ?? n);
        const parent = direct.path[direct.path.length - 2];
        if (parent.startsWith('d:') && deviceMap.get(parent.slice(2))?.state === 'offline' &&
          !reachableWithout(gateways.map((g) => 'd:' + g.id), adjacency, 'd:' + d.id, parent)) upstream = names.get(parent) ?? null;
      }
    } else if (sitePath && sitePath.path.length > 1) {
      ambiguous = sitePath.count > 1;
      if (!ambiguous) {
        path = sitePath.path.map((s) => sitesById.get(s) ?? s);
        const parentSite = sitePath.path[sitePath.path.length - 2];
        const parentDevices = devices.filter((x) => x.site_id === parentSite && x.state !== 'inactive');
        if (parentDevices.length && parentDevices.every((x) => x.state === 'offline') &&
          !reachableWithout(gateways.flatMap((g) => g.site_id ? [g.site_id] : []), siteAdj, d.site_id!, parentSite))
          upstream = sitesById.get(parentSite) ?? null;
      }
    }
    result.devices[d.id] = { neighbors: [...(adjacency.get('d:' + d.id) ?? [])].map((n) => names.get(n) ?? n),
      upstream, path, devicePath: direct && !ambiguous && direct.path.every((n) => n.startsWith('d:'))
        ? direct.path.map((n) => names.get(n) ?? n) : [], ambiguous };
  }
  return result;
}

function parseMetrics(value: unknown): RadioMetrics | null {
  const m = row(value);
  if (!Array.isArray(m.ports)) return null;
  const ports = m.ports.flatMap((v): EthernetPort[] => {
    const p = row(v), name = str(p.name), mbps = number(p.mbps);
    return name && mbps && (p.duplex === 'full' || p.duplex === 'half') ? [{ name, mbps, duplex: p.duplex }] : [];
  });
  return { uptime: number(m.uptime), power: str(m.power), batteryTime: number(m.batteryTime), ports,
    measuredAt: str(m.measuredAt), runningOnBattery: typeof m.runningOnBattery === 'boolean' ? m.runningOnBattery : null,
    voltage: number(m.voltage), latency: (() => {
      const l = row(m.latency), ms = number(l.ms), at = str(l.at);
      return ms !== null && at && Number.isFinite(Date.parse(at)) ? { ms, at } : null;
    })() };
}

export function radioDiagnostic(sample: TelemetrySample | undefined, current: RadioMetrics | null,
  at: Date, topology?: NetworkTopology['devices'][string]): Diagnostic {
  const before = parseMetrics(sample?.metrics), beforeAt = sample?.last_online_at ?? null;
  // Compara o instante estimado de boot. Tolera a diferença entre as coletas.
  const beforeTime = before?.measuredAt ? Date.parse(before.measuredAt) : beforeAt?.getTime();
  const afterTime = current?.measuredAt ? Date.parse(current.measuredAt) : at.getTime();
  let restart: boolean | null = null;
  if (before?.uptime != null && current?.uptime != null && beforeTime != null && Number.isFinite(beforeTime) && Number.isFinite(afterTime)) {
    // Sem timestamps do equipamento, uma leitura repetida pode ser cache do UISP.
    if ((before.measuredAt && current.measuredAt && afterTime > beforeTime) ||
      ((!before.measuredAt || !current.measuredAt) && current.uptime < before.uptime)) {
      const bootShift = (afterTime - current.uptime * 1000) - (beforeTime - before.uptime * 1000);
      const newBoot = afterTime - current.uptime * 1000;
      const plausibleBoot = afterTime > beforeTime && newBoot >= beforeTime - 30000 && newBoot <= afterTime;
      restart = plausibleBoot && (bootShift > 90000 ||
        !!(before.measuredAt && current.measuredAt && current.uptime < before.uptime && bootShift > 10000))
        ? true : Math.abs(bootShift) > 90000 ? null : false;
    } else if (before.measuredAt && current.measuredAt && afterTime === beforeTime && current.uptime === before.uptime) {
      restart = false;
    }
  }
  return { before, after: current, before_at: beforeAt?.toISOString() ?? null, restart,
    upstream: topology?.upstream ?? null, path: topology?.devicePath ?? [] };
}

export function healthChanges(d: Diagnostic): HealthChange[] {
  const changes: HealthChange[] = [];
  if (d.restart && d.before?.uptime != null && d.after?.uptime != null)
    changes.push({ kind: 'RESTART', text: 'Evidência: uptime ' + uptimeText(d.before.uptime) + ' → ' +
      uptimeText(d.after.uptime) + '; reinício identificado pela mudança do uptime.' });
  if (d.before?.runningOnBattery != null && d.after?.runningOnBattery != null &&
    d.before.runningOnBattery !== d.after.runningOnBattery) {
    changes.push({ kind: 'POWER_CHANGED', text: d.after.runningOnBattery
      ? 'Equipamento passou a operar em bateria.' : 'Equipamento deixou de operar em bateria.' });
  }
  for (const port of d.after?.ports ?? []) {
    const old = d.before?.ports.find((p) => p.name === port.name);
    if (!old || old.mbps === port.mbps && old.duplex === port.duplex) continue;
    const degraded = port.mbps < old.mbps || port.mbps === old.mbps && old.duplex === 'full' && port.duplex === 'half';
    const improved = port.mbps > old.mbps || port.mbps === old.mbps && old.duplex === 'half' && port.duplex === 'full';
    if (degraded || improved) changes.push({ kind: degraded ? 'ETHERNET_DEGRADED' : 'ETHERNET_RECOVERED',
      text: 'Ethernet ' + port.name + ': ' + old.mbps + ' Mbps ' + old.duplex.toUpperCase() +
        ' → ' + port.mbps + ' Mbps ' + port.duplex.toUpperCase() + '.' });
  }
  return changes;
}

// Leituras observadas, sem atribuir causa a uma simples perda de comunicação.
export function diagnosticEvidence(d: Diagnostic | undefined, phase: 'DOWN' | 'UP', at: Date): string[] {
  if (!d) return [];
  const parts: string[] = [];
  const m = phase === 'DOWN' ? d.before : d.after;
  if (phase === 'UP' && d.restart === true && d.before?.uptime != null && d.after?.uptime != null)
    parts.push('uptime ' + uptimeText(d.before.uptime) + ' → ' + uptimeText(d.after.uptime) +
      '; reinício identificado pela mudança do uptime');
  else if (m?.uptime != null) parts.push('uptime ' + (phase === 'DOWN' ? 'anterior ' : 'atual ') + uptimeText(m.uptime));
  if (phase === 'DOWN' && d.upstream) parts.push('equipamento a montante offline: ' + d.upstream);
  if (phase === 'UP') {
    for (const change of healthChanges(d).filter(c => c.kind !== 'RESTART')) parts.push(change.text.replace(/\.$/, ''));
  }
  const pingAt = m?.latency ? Date.parse(m.latency.at) : NaN;
  if (m?.latency && Number.isFinite(pingAt) && pingAt <= +at + 30000 && +at - pingAt <= 300000)
    parts.push('ping UISP ' + m.latency.ms + ' ms em ' +
      new Date(pingAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }));
  for (const p of m?.ports ?? []) {
    if (!parts.some(s => s.startsWith('Ethernet ' + p.name + ':')))
      parts.push('Ethernet ' + p.name + ': ' + p.mbps + ' Mbps ' + p.duplex.toUpperCase());
  }
  return parts;
}

export function diagnosticText(d: Diagnostic | null | undefined, phase: 'DOWN' | 'UP') {
  if (!d) return '';
  const lines: string[] = [];
  if (d.upstream) lines.push('Possível falha a montante: ' + d.upstream + '.');
  if (d.path.length > 1) lines.push('Caminho estimado UISP: ' + d.path.join(' → '));
  const m = phase === 'DOWN' ? d.before : d.after;
  if (m) {
    if (m.uptime !== null) lines.push('Uptime ' + (phase === 'DOWN' ? 'anterior' : 'atual') + ': ' + uptimeText(m.uptime));
    if (m.latency) lines.push('Amostra de ping UISP: ' + m.latency.ms + ' ms em ' +
      new Date(m.latency.at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }));
    if (m.power !== null) lines.push('Estado de alimentação UISP: ' + m.power);
    if (m.runningOnBattery != null) lines.push('Em bateria: ' + (m.runningOnBattery ? 'sim' : 'não'));
    if (m.voltage != null) lines.push('Tensão de entrada: ' + m.voltage + ' V');
    if (m.batteryTime !== null) lines.push('Tempo de bateria informado: ' + m.batteryTime);
    for (const p of m.ports) lines.push('Ethernet ' + p.name + ': ' + p.mbps + ' Mbps ' + p.duplex.toUpperCase());
  }
  if (phase === 'UP') {
    if (d.communication_interrupted) lines.push('UISP: offline → online.');
    if (d.restart === true) lines.push(...healthChanges(d).filter(c => c.kind === 'RESTART').map(c => c.text));
    else if (!d.communication_interrupted && d.restart === null && !d.before && !d.after)
      lines.push('Causa não identificada.');
    const priorPing = d.before?.latency;
    if (d.communication_interrupted && priorPing && d.before_at &&
      Date.parse(d.before_at) - Date.parse(priorPing.at) >= 0 &&
      Date.parse(d.before_at) - Date.parse(priorPing.at) <= 300000 && priorPing.ms >= 100)
      lines.push('Latência elevada antes da perda: ' + priorPing.ms + ' ms.');
    if (d.restart && d.before?.uptime != null) lines.push('Uptime anterior: ' + uptimeText(d.before.uptime));
    for (const change of healthChanges(d).filter((c) => c.kind !== 'RESTART')) lines.push(change.text);
  }
  return lines.join('\n');
}
