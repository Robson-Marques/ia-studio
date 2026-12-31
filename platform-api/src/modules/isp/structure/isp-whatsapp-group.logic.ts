import type { RadioObservation } from './isp-radio-monitor.repository';
import type { NetworkState } from './uisp-structure';

export type AlertSite = { id: string; name: string; state: NetworkState };

/** Usa os nomes e estados recebidos do UISP, independentemente da categoria ou do nome. */
export function networkAlertStates(devices: RadioObservation[], sites: AlertSite[] = []) {
  const known = (state: NetworkState) => state === 'offline' || state === 'online';
  const bySite = new Map<string, NetworkState[]>();
  for (const device of devices) {
    if (!device.site_id || device.state === 'inactive') continue;
    const states = bySite.get(device.site_id) ?? [];
    states.push(device.state);
    bySite.set(device.site_id, states);
  }
  const siteState = (site: AlertSite): NetworkState => {
    if (site.state === 'inactive') return 'inactive';
    if (known(site.state)) return site.state;
    const states = bySite.get(site.id) ?? [];
    // O cadastro do site costuma retornar "active", sem indicar conectividade.
    // Confirma o retorno quando todos os equipamentos ativos estiverem online.
    if (states.length && states.every((state) => state === 'online')) return 'online';
    if (states.length >= 2 && states.every((state) => state === 'offline')) return 'offline';
    return 'unknown';
  };
  return [
    ...devices.filter((d) => known(d.state)).map((d) => ({
      id: 'device:' + d.id, legacyId: 'ap:' + d.id, name: d.name, siteName: d.site_name,
      state: d.state === 'offline' ? 'DOWN' : 'UP',
    })),
    ...sites.map((site) => ({ site, state: siteState(site) })).filter(({ state }) => known(state)).map(({ site, state }) => ({
      id: 'site:' + site.id, legacyId: site.id, name: site.name, siteName: null,
      state: state === 'offline' ? 'DOWN' : 'UP',
    })),
  ];
}

export function groupAlertText(name: string, state: string, at: Date, downAt: Date | null, siteName?: string | null, device = false) {
  const date = at.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const location = siteName && siteName !== name ? '\nSite: ' + siteName : '';
  if (state === 'DOWN') return '🔴 ' + name + (device ? ' sem comunicação com UISP' : ' offline') + location + '\nDetectado em ' + date;
  const seconds = downAt ? Math.max(0, Math.floor((at.getTime() - downAt.getTime()) / 1000)) : null;
  return '🟢 ' + name + (device ? ' comunicação restabelecida' : ' online') + location + '\nDetectado em ' + date +
    (seconds === null ? '' : '\nDuração observada: ' + Math.floor(seconds / 60) + 'min ' + seconds % 60 + 's');
}
