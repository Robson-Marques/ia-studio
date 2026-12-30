import type { RadioObservation } from './isp-radio-monitor.repository';
import type { NetworkState } from './uisp-structure';

export type AlertSite = { id: string; name: string; state: NetworkState };

/** Usa os nomes e estados recebidos do UISP, independentemente da categoria ou do nome. */
export function networkAlertStates(devices: RadioObservation[], sites: AlertSite[] = []) {
  const known = (state: NetworkState) => state === 'offline' || state === 'online';
  return [
    ...devices.filter((d) => known(d.state)).map((d) => ({
      id: 'device:' + d.id, legacyId: 'ap:' + d.id, name: d.name, siteName: d.site_name,
      state: d.state === 'offline' ? 'DOWN' : 'UP',
    })),
    ...sites.filter((s) => known(s.state)).map((s) => ({
      id: 'site:' + s.id, legacyId: null, name: s.name, siteName: null,
      state: s.state === 'offline' ? 'DOWN' : 'UP',
    })),
  ];
}

export function groupAlertText(name: string, state: string, at: Date, downAt: Date | null, siteName?: string | null) {
  const date = at.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const location = siteName && siteName !== name ? '\nSite: ' + siteName : '';
  if (state === 'DOWN') return '🔴 ' + name + ' offline' + location + '\nDetectado em ' + date;
  const seconds = downAt ? Math.max(0, Math.floor((at.getTime() - downAt.getTime()) / 1000)) : null;
  return '🟢 ' + name + ' online' + location + '\nDetectado em ' + date +
    (seconds === null ? '' : '\nDuração observada: ' + Math.floor(seconds / 60) + 'min ' + seconds % 60 + 's');
}
