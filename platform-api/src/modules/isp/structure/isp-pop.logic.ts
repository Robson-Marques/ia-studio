import type { RadioObservation } from './isp-radio-monitor.repository';

export type NetworkIncidentObservation = RadioObservation & { kind: 'AP' | 'POP'; ticket_suppressed: boolean };

/** Um POP inteiro exige um AP e pelo menos dois equipamentos ativos, todos offline. */
export function networkIncidentObservations(radios: RadioObservation[]): NetworkIncidentObservation[] {
  const aps = radios.filter((r) => r.is_ap === true);
  const sites = new Map<string, RadioObservation[]>();
  for (const device of radios) {
    if (!device.site_id || !/^POP(?:$|[\s_:\-])/i.test(device.site_name ?? '')) continue;
    const list = sites.get(device.site_id) ?? [];
    list.push(device); sites.set(device.site_id, list);
  }
  const downSites = new Set<string>();
  const pops: NetworkIncidentObservation[] = [];
  for (const [id, all] of sites) {
    const active = all.filter((ap) => ap.state !== 'inactive');
    if (!active.some((device) => device.is_ap)) continue;
    const allDown = active.length >= 2 && active.every((ap) => ap.state === 'offline');
    if (allDown) downSites.add(id);
    // Um AP online confirma que o POP deixou de estar totalmente indisponível.
    const state = allDown ? 'offline' : active.some((ap) => ap.state === 'online') ? 'online' : 'unknown';
    pops.push({ ...active[0], id: 'pop:' + id, name: active[0].site_name ?? id, model: '',
      state, site_id: id, kind: 'POP', ticket_suppressed: false, is_ap: false });
  }
  return [...aps.map((ap): NetworkIncidentObservation => ({ ...ap, kind: 'AP',
    ticket_suppressed: !!ap.site_id && downSites.has(ap.site_id) })), ...pops];
}
