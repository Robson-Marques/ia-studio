import type { RadioObservation } from './isp-radio-monitor.repository';

export function siteRadioStates(radios: RadioObservation[]) {
  const sites = new Map<string, { name: string; states: string[] }>();
  for (const radio of radios) {
    if (!radio.site_id) continue;
    const site = sites.get(radio.site_id) ?? { name: radio.site_name ?? radio.site_id, states: [] };
    if (radio.state !== 'inactive') site.states.push(radio.state);
    sites.set(radio.site_id, site);
  }
  return [...sites].flatMap(([id, site]) => {
    const state = site.states.length && site.states.every((s) => s === 'offline') ? 'DOWN'
      : site.states.length && site.states.every((s) => s === 'online') ? 'UP' : null;
    return state ? [{ id, name: site.name, state, count: site.states.length }] : [];
  });
}

export function groupAlertText(site: string, state: string, at: Date, downAt: Date | null, count: number) {
  const date = at.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  if (state === 'DOWN') return '🔴 Rede offline — ' + site + '\nDetectado em ' + date +
    '\nRádios offline: ' + count;
  const seconds = downAt ? Math.max(0, Math.floor((at.getTime() - downAt.getTime()) / 1000)) : null;
  return '🟢 Rede normalizada — ' + site + '\nDetectado em ' + date +
    (seconds === null ? '' : '\nDuração observada: ' + Math.floor(seconds / 60) + 'min ' + seconds % 60 + 's') +
    '\nRádios online: ' + count;
}
