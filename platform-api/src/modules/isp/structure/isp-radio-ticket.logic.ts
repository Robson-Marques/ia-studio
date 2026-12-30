export type TicketRow = Record<string, unknown>;

export function ticketState(row: TicketRow): 'open' | 'closed' | 'unknown' {
  const final = String(row.finalizar_atendimento ?? '').trim().toUpperCase();
  const status = String(row.status ?? '').trim().toUpperCase();
  const support = String(row.su_status ?? '').trim().toUpperCase();
  if (final === 'S' || ['F', 'C'].includes(status) || support === 'S') return 'closed';
  if (status === 'T' && ['EP', 'N', ''].includes(support) && ['', 'N'].includes(final)) return 'open';
  return 'unknown';
}

export function eventMarker(incidentId: string, kind: 'DOWN' | 'UP') {
  return '[IASTUDIO-RADIO-EVENT:' + incidentId + ':' + kind + ']';
}

export function elapsed(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'min ' + s % 60 + 's';
}

function stamp(date: Date) {
  return date.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

export function radioEventText(
  incident: { id: string; device_name: string; site_name: string | null; opened_at: Date; resolved_at: Date | null; kind?: string },
  kind: 'DOWN' | 'UP', previousUp: Date | null,
) {
  const lines = [eventMarker(incident.id, kind)];
  if (incident.kind === 'POP') lines.push('Site: ' + (incident.site_name ?? incident.device_name));
  else lines.push(incident.device_name,
    'Site: ' + (incident.site_name ?? 'Sem site associado'));
  if (kind === 'DOWN') {
    lines.push((previousUp ? 'Reincidência — offline detectado em ' : 'Offline detectado em ') + stamp(incident.opened_at));
    if (previousUp) lines.push('Tempo desde a normalização anterior: ' +
      elapsed((incident.opened_at.getTime() - previousUp.getTime()) / 1000));
  } else {
    if (!incident.resolved_at) throw new Error('Restabelecimento ainda não observado.');
    lines.push('Normalização detectada em ' + stamp(incident.resolved_at),
      'Queda detectada em ' + stamp(incident.opened_at),
      'Duração observada: ' + elapsed((incident.resolved_at.getTime() - incident.opened_at.getTime()) / 1000),
      'Atendimento permanece aberto para encerramento pela equipe.');
  }
  return lines.join('\n');
}
