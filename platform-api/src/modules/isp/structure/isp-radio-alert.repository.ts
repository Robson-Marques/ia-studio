import { randomUUID } from 'crypto';
import type { Prisma, IspRadioAlertEpisode, IspRadioIncident, IspRadioTicket, IspRadioTicketOccurrence } from '@prisma/client';
import type { RadioObservation } from './isp-radio-monitor.repository';
import type { HealthPulse } from './isp-radio-telemetry.repository';
import type { Diagnostic } from './uisp-telemetry';
import { advanceAlertWatch, alertEpisodeMessage, alertEvidence, latencyEvidence, repairLegacyEvidence, stripUnavailableLatency, SUMMARY_MS, type AlertWatch } from './isp-radio-alert.logic';

type LegacyIncident = IspRadioIncident & { ticket_occurrence?: (IspRadioTicketOccurrence & { ticket: IspRadioTicket }) | null };

export async function reconcileRadioAlerts(tx: Prisma.TransactionClient, connectionId: string, at: Date,
  devices: RadioObservation[], pulses: HealthPulse[], legacy: LegacyIncident[],
  diagnostics = new Map<string, Diagnostic>()) {
  const [watches, tickets] = await Promise.all([
    tx.ispRadioAlertWatch.findMany({ where: { connection_id: connectionId } }),
    tx.ispRadioTicket.findMany({ where: { connection_id: connectionId, closed_at: null }, select: { id: true } }),
  ]);
  // Versões anteriores encerravam episódios por silêncio. Se a OS segue aberta,
  // recupera o episódio mais recente para continuar o mesmo acompanhamento.
  const episodes = await tx.ispRadioAlertEpisode.findMany({ where: { connection_id: connectionId,
    OR: [{ closed_at: null }, { ticket_id: { in: tickets.map(t => t.id) } }] }, orderBy: { first_at: 'desc' } });
  const previous = new Map(watches.map(w => [w.device_id, w]));
  const byKey = new Map<string, IspRadioAlertEpisode>();
  for (const e of episodes.sort((a, b) => Number(!!a.closed_at) - Number(!!b.closed_at))) {
    const key = connectionId + ':' + e.device_id + ':' + e.kind;
    if (byKey.has(key)) continue;
    let current = e;
    if (e.closed_at) current = await tx.ispRadioAlertEpisode.update({ where: { id: e.id },
      data: { closed_at: null, active_key: key } });
    if (!current.cycle_counted) {
      const condition = current.kind === 'LATENCY' || current.kind === 'COMMUNICATION';
      const count = condition && current.condition_active ? Math.max(0, current.occurrence_count - 1) : current.occurrence_count;
      current = await tx.ispRadioAlertEpisode.update({ where: { id: current.id }, data: {
        cycle_counted: true, occurrence_count: count, reported_count: count, accounted_cycles: count } });
    }
    byKey.set(key, current);
  }
  const byDevice = new Map(devices.map(d => [d.id, d]));
  const legacyIds = new Set(legacy.map(i => i.device_id));
  const adopted: string[] = [];
  const updates: Array<Record<string, unknown>> = [];
  const currentWatches = new Map<string, AlertWatch>();
  const emitted: Array<{ id: string; device_id: string; device_name: string; site_id: string | null;
    site_name: string | null; kind: string; message: string; observed_at: Date; episode_id: string;
    previous_message: string | null; ticket_id: string | null; connection_id: string; cycle_count: number | null;
    format_only: boolean }> = [];
  const emit = (e: IspRadioAlertEpisode, d: RadioObservation, prior: string | null, formatOnly = false) => {
    emitted.push({ id: randomUUID(), device_id: d.id, device_name: d.name, site_id: d.site_id,
      site_name: d.site_name, kind: e.kind, message: e.message, observed_at: at, connection_id: connectionId,
      episode_id: e.id, previous_message: prior, ticket_id: e.ticket_id,
      cycle_count: formatOnly ? null : e.occurrence_count, format_only: formatOnly });
  };
  // Corrige apenas frases geradas pela automação. A fila atualiza a OS sem novo aviso.
  for (const [key, e] of byKey) {
    const d = byDevice.get(e.device_id);
    if (!d) continue;
    const previousMessage = e.message;
    const message = repairLegacyEvidence(stripUnavailableLatency(previousMessage));
    const detail = e.detail ? repairLegacyEvidence(stripUnavailableLatency(e.detail)) || null : null;
    if (message === e.message && detail === e.detail) continue;
    const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: { message, detail } });
    byKey.set(key, updated);
    if (message !== previousMessage && e.ticket_id) emit(updated, d, previousMessage, true);
  }
  const create = async (d: RadioObservation, kind: string, active: boolean, detail: string | null, silent = false) => {
    const key = connectionId + ':' + d.id + ':' + kind;
    const count = active ? 0 : 1;
    const message = alertEpisodeMessage(d.name, kind, at, count, active, detail, active ? { down: at } : undefined);
    const e = await tx.ispRadioAlertEpisode.create({ data: { connection_id: connectionId, device_id: d.id,
      device_name: d.name, site_id: d.site_id, kind, active_key: key, first_at: at, last_at: at,
      quiet_since: active ? null : at, down_at: active ? at : null, condition_active: active, reported_active: active,
      occurrence_count: count, reported_count: count, cycle_counted: true,
      next_summary_at: new Date(at.getTime() + SUMMARY_MS), message, detail } });
    byKey.set(key, e);
    if (!silent) emit(e, d, null);
    return e;
  };
  for (const d of devices) {
    const old = previous.get(d.id);
    const w = advanceAlertWatch(old, d.state, d.latencySamples ?? [], at);
    currentWatches.set(d.id, w);
    const fields = { communication_active: w.communication_active, latency_active: w.latency_active,
      high_count: w.high_count, low_count: w.low_count, high_started_at: w.high_started_at,
      last_sample_at: w.last_sample_at, last_latency_ms: w.last_latency_ms, current_kind: w.current_kind,
      blocked_until_clear: w.blocked_until_clear };
    const same = old && Object.entries(fields).every(([k, v]) => {
      const before = old[k as keyof typeof old];
      return v instanceof Date && before instanceof Date ? +v === +before : v === before;
    });
    if (!same) updates.push({ connection_id: connectionId, device_id: d.id, ...fields });
    const legacyIncident = legacy.find(i => i.device_id === d.id && i.ticket_occurrence?.ticket.ixc_os_id &&
      !i.ticket_occurrence.ticket.closed_at);
    if (legacyIncident?.ticket_occurrence) {
      const ticketId = legacyIncident.ticket_occurrence.ticket_id;
      const key = connectionId + ':' + d.id + ':COMMUNICATION';
      let e = byKey.get(key) ?? byKey.get(connectionId + ':' + d.id + ':LATENCY');
      if (!e) {
        const first = legacyIncident.opened_at;
        const message = alertEpisodeMessage(d.name, 'COMMUNICATION', first, 0, true, latencyEvidence(w, at), { down: first });
        e = await tx.ispRadioAlertEpisode.create({ data: { connection_id: connectionId, device_id: d.id,
          device_name: d.name, site_id: d.site_id, kind: 'COMMUNICATION', active_key: key,
          first_at: first, last_at: first, down_at: first, condition_active: true, reported_active: true,
          occurrence_count: 0, reported_count: 0, cycle_counted: true, ticket_id: ticketId,
          legacy_incident_id: legacyIncident.id, next_summary_at: new Date(at.getTime() + SUMMARY_MS), message } });
        byKey.set(key, e);
      } else if (!e.ticket_id || !e.legacy_incident_id) {
        e = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: {
          ticket_id: ticketId, legacy_incident_id: legacyIncident.id, down_at: e.down_at ?? legacyIncident.opened_at } });
        byKey.set(connectionId + ':' + d.id + ':' + e.kind, e);
      }
      adopted.push(legacyIncident.id);
    }
    if (w.current_kind) {
      const key = connectionId + ':' + d.id + ':' + w.current_kind;
      const e = byKey.get(key);
      const detail = alertEvidence(w.current_kind, 'DOWN', w, diagnostics.get(d.id), at);
      if (!e) await create(d, w.current_kind, true, detail, !old && legacyIds.has(d.id));
      else if (!e.condition_active) {
        const previousMessage = e.message;
        const message = alertEpisodeMessage(e.device_name, e.kind, e.first_at, e.occurrence_count, true, detail, { down: at });
        const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: {
          condition_active: true, quiet_since: null, down_at: at, last_at: at, detail, message,
          reported_active: true, revision: { increment: 1 } } });
        byKey.set(key, updated);
        emit(updated, d, previousMessage);
      }
    }
  }
  if (adopted.length) await tx.ispRadioIncident.updateMany({ where: { id: { in: adopted } },
    data: { episode_managed: true } });
  if (updates.length) await tx.$executeRaw`
    INSERT INTO "IspRadioAlertWatch" (connection_id, device_id, communication_active, latency_active,
      high_count, low_count, high_started_at, last_sample_at, last_latency_ms, current_kind, blocked_until_clear)
    SELECT connection_id, device_id, communication_active, latency_active, high_count, low_count,
      high_started_at, last_sample_at, last_latency_ms, current_kind, blocked_until_clear
    FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS x(connection_id text, device_id text,
      communication_active boolean, latency_active boolean, high_count integer, low_count integer,
      high_started_at timestamp, last_sample_at timestamp, last_latency_ms double precision,
      current_kind text, blocked_until_clear boolean)
    ON CONFLICT (connection_id, device_id) DO UPDATE SET communication_active = EXCLUDED.communication_active,
      latency_active = EXCLUDED.latency_active, high_count = EXCLUDED.high_count, low_count = EXCLUDED.low_count,
      high_started_at = EXCLUDED.high_started_at, last_sample_at = EXCLUDED.last_sample_at,
      last_latency_ms = EXCLUDED.last_latency_ms, current_kind = EXCLUDED.current_kind,
      blocked_until_clear = EXCLUDED.blocked_until_clear
  `;
  for (const p of pulses) {
    const d = byDevice.get(p.device_id);
    if (!d) continue;
    const key = connectionId + ':' + d.id + ':' + p.kind, e = byKey.get(key);
    const detail = p.detail.startsWith('Evidência: ') ? p.detail : 'Evidência: ' + p.detail;
    if (!e) await create(d, p.kind, false, detail);
    else {
      const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: {
        last_at: at, quiet_since: at, occurrence_count: { increment: 1 }, summary_pending: true, detail } });
      byKey.set(key, updated);
    }
  }
  for (const [key, e] of byKey) {
    const d = byDevice.get(e.device_id);
    if (!d) continue;
    const condition = e.kind === 'LATENCY' || e.kind === 'COMMUNICATION';
    const w = currentWatches.get(d.id);
    // Apenas um retorno confirmado conclui e conta o ciclo.
    if (condition && e.condition_active && d.state === 'online' && w && w.current_kind !== e.kind) {
      const evidence = [e.detail?.startsWith('Evidência: ') ? e.detail.slice('Evidência: '.length) : '',
        alertEvidence(e.kind, 'UP', w, diagnostics.get(d.id), at).replace(/^Evidência: /, '')].filter(Boolean);
      const detail = evidence.length ? 'Evidência: ' + [...new Set(evidence)].join(' · ') : '';
      const count = e.occurrence_count + 1;
      const message = alertEpisodeMessage(e.device_name, e.kind, e.first_at, count, false, detail,
        { down: e.down_at ?? e.last_at, up: at });
      const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: {
        condition_active: false, quiet_since: at, last_at: at, detail, message, occurrence_count: count,
        reported_count: count, reported_active: false, summary_pending: false, revision: { increment: 1 } } });
      byKey.set(key, updated);
      emit(updated, d, e.message);
    } else if (!condition && e.summary_pending && e.next_summary_at <= at) {
      const message = alertEpisodeMessage(e.device_name, e.kind, e.first_at, e.occurrence_count, false, e.detail);
      const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: { message,
        reported_count: e.occurrence_count, summary_pending: false, revision: { increment: 1 },
        next_summary_at: new Date(at.getTime() + SUMMARY_MS) } });
      byKey.set(key, updated);
      emit(updated, d, e.message);
    }
  }
  if (emitted.length) await tx.ispRadioHealthEvent.createMany({ data: emitted });
  // Os avisos WhatsApp são criados após confirmação da OS no IXC.
}
