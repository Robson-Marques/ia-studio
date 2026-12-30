import type { RadioObservation } from './isp-radio-monitor.repository';
import type { NetworkIncidentObservation } from './isp-pop.logic';

type IncidentIdentity = { device_id: string; device_name: string; site_id: string | null; site_name: string | null; kind: string };
const normalized = (value: string | null) => (value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

export function matchIncidentObservation(incident: IncidentIdentity, devices: RadioObservation[], observations: NetworkIncidentObservation[]) {
  const exact = observations.find((r) => r.id === incident.device_id);
  if (exact) return exact;
  // Versões antigas podem ter gravado o prefixo junto ao ID do equipamento.
  const bare = incident.device_id.replace(/^(?:ap|device):/, '');
  if (bare !== incident.device_id) {
    const byId = devices.find((r) => r.id === bare);
    if (byId) return { ...byId, kind: 'DEVICE' as const, ticket_suppressed: false };
  }
  if (incident.kind === 'POP' || incident.device_id.startsWith('pop:')) return undefined;
  // Um ID pode mudar após recriar o equipamento no UISP. Só aceita nome
  // inequívoco dentro do mesmo site, quando o ID antigo não foi retornado.
  const matches = devices.filter((r) => normalized(r.name) === normalized(incident.device_name) &&
    (incident.site_id ? r.site_id === incident.site_id :
      !!incident.site_name && normalized(r.site_name) === normalized(incident.site_name)));
  return matches.length === 1 ? { ...matches[0], kind: 'DEVICE' as const, ticket_suppressed: false } : undefined;
}
