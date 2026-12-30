import type { RadioObservation } from './isp-radio-monitor.repository';

export type NetworkIncidentObservation = RadioObservation & { kind: 'DEVICE' | 'POP'; ticket_suppressed: boolean };

/** Cada equipamento usa seu ID e nome do NMS. O site agrupa os equipamentos pelo vínculo do NMS. */
export function networkIncidentObservations(devices: RadioObservation[]): NetworkIncidentObservation[] {
  const sites = new Map<string, RadioObservation[]>();
  for (const device of devices) {
    if (!device.site_id) continue;
    const list = sites.get(device.site_id) ?? [];
    list.push(device); sites.set(device.site_id, list);
  }
  const downSites = new Set<string>();
  const pops: NetworkIncidentObservation[] = [];
  for (const [id, all] of sites) {
    const active = all.filter((device) => device.state !== 'inactive');
    if (!active.length) continue;
    const allDown = active.length >= 2 && active.every((device) => device.state === 'offline');
    if (allDown) downSites.add(id);
    const state = allDown ? 'offline' : active.some((device) => device.state === 'online') ? 'online' : 'unknown';
    pops.push({ ...active[0], id: 'pop:' + id, name: active[0].site_name ?? id, model: '',
      state, site_id: id, kind: 'POP', ticket_suppressed: false });
  }
  return [...devices.map((device): NetworkIncidentObservation => ({ ...device, kind: 'DEVICE',
    ticket_suppressed: !!device.site_id && downSites.has(device.site_id) })), ...pops];
}
