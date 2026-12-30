import type { RadioObservation } from './isp-radio-monitor.repository';

export function siteRadioStates(radios: RadioObservation[]) {
  return radios.filter((r) => r.is_ap && r.site_id && (r.state === 'offline' || r.state === 'online'))
    .map((r) => ({ id: 'ap:' + r.id, name: r.name + ' | ' + (r.site_name ?? r.site_id),
      state: r.state === 'offline' ? 'DOWN' : 'UP', count: 1 }));
}

export function groupAlertText(site: string, state: string, at: Date, downAt: Date | null, _count: number) {
  const date = at.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  if (state === 'DOWN') return '🔴 AP offline — ' + site + '\nDetectado em ' + date;
  const seconds = downAt ? Math.max(0, Math.floor((at.getTime() - downAt.getTime()) / 1000)) : null;
  return '🟢 AP online — ' + site + '\nDetectado em ' + date +
    (seconds === null ? '' : '\nDuração observada: ' + Math.floor(seconds / 60) + 'min ' + seconds % 60 + 's');
}
