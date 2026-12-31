import { randomUUID } from 'crypto';
import type { Prisma, IspRadioAlertEpisode, IspRadioIncident } from '@prisma/client';
import type { RadioObservation } from './isp-radio-monitor.repository';
import type { HealthPulse } from './isp-radio-telemetry.repository';
import type { Diagnostic } from './uisp-telemetry';
import { advanceAlertWatch, alertEpisodeMessage, latencyEvidence, SUMMARY_MS, type AlertWatch } from './isp-radio-alert.logic';

export async function reconcileRadioAlerts(tx: Prisma.TransactionClient, connectionId: string, at: Date,
  devices: RadioObservation[], pulses: HealthPulse[], legacy: IspRadioIncident[],
  diagnostics = new Map<string, Diagnostic>()) {
  const [watches, episodes, routes] = await Promise.all([
    tx.ispRadioAlertWatch.findMany({ where: { connection_id: connectionId } }),
    tx.ispRadioAlertEpisode.findMany({ where: { connection_id: connectionId, closed_at: null } }),
    tx.ispWhatsappGroupRoute.findMany({ where: { uisp_id: connectionId, enabled: true } }),
  ]);
  const previous = new Map(watches.map(w => [w.device_id, w]));
  const byKey = new Map(episodes.map(e => [e.active_key, e]));
  const byDevice = new Map(devices.map(d => [d.id, d]));
  const legacyIds = new Set(legacy.map(i => i.device_id));
  const updates: Array<Record<string, unknown>> = [];
  const currentWatches = new Map<string, AlertWatch>();
  const emitted: Array<{ id: string; device_id: string; device_name: string; site_id: string | null;
    site_name: string | null; kind: string; message: string; observed_at: Date; episode_id: string;
    previous_message: string | null; ticket_id: string | null; revision: number; delta: number }> = [];
  const emit = (e: IspRadioAlertEpisode, d: RadioObservation, prior: string | null, delta = 0) => {
    emitted.push({ id: randomUUID(), device_id: d.id, device_name: d.name, site_id: d.site_id,
      site_name: d.site_name, kind: e.kind, message: e.message, observed_at: at,
      episode_id: e.id, previous_message: prior, ticket_id: e.ticket_id, revision: e.revision, delta });
  };
  const create = async (d: RadioObservation, kind: string, active: boolean, detail: string | null, silent = false) => {
    const key = connectionId + ':' + d.id + ':' + kind;
    const message = alertEpisodeMessage(d.name, kind, at, 1, active, detail);
    const e = await tx.ispRadioAlertEpisode.create({ data: { connection_id: connectionId, device_id: d.id,
      device_name: d.name, site_id: d.site_id, kind, active_key: key, first_at: at, last_at: at,
      quiet_since: active ? null : at, condition_active: active, reported_active: active,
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
      last_sample_at: w.last_sample_at, last_latency_ms: w.last_latency_ms, current_kind: w.current_kind };
    const same = old && Object.entries(fields).every(([k, v]) => {
      const before = old[k as keyof typeof old];
      return v instanceof Date && before instanceof Date ? +v === +before : v === before;
    });
    if (!same) updates.push({ connection_id: connectionId, device_id: d.id, ...fields });
    if (w.current_kind) {
      const key = connectionId + ':' + d.id + ':' + w.current_kind;
      const e = byKey.get(key);
      if (!e) {
        await create(d, w.current_kind, true, latencyEvidence(w, at), !old && legacyIds.has(d.id));
      } else if (!e.condition_active) {
        const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: {
          condition_active: true, quiet_since: null, last_at: at, occurrence_count: { increment: 1 },
          summary_pending: true, detail: latencyEvidence(w, at) } });
        byKey.set(key, updated);
      }
    }
  }
  if (updates.length) await tx.$executeRaw`
    INSERT INTO "IspRadioAlertWatch" (connection_id, device_id, communication_active, latency_active,
      high_count, low_count, high_started_at, last_sample_at, last_latency_ms, current_kind)
    SELECT connection_id, device_id, communication_active, latency_active, high_count, low_count,
      high_started_at, last_sample_at, last_latency_ms, current_kind
    FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS x(connection_id text, device_id text,
      communication_active boolean, latency_active boolean, high_count integer, low_count integer,
      high_started_at timestamp, last_sample_at timestamp, last_latency_ms double precision, current_kind text)
    ON CONFLICT (connection_id, device_id) DO UPDATE SET communication_active = EXCLUDED.communication_active,
      latency_active = EXCLUDED.latency_active, high_count = EXCLUDED.high_count, low_count = EXCLUDED.low_count,
      high_started_at = EXCLUDED.high_started_at, last_sample_at = EXCLUDED.last_sample_at,
      last_latency_ms = EXCLUDED.last_latency_ms, current_kind = EXCLUDED.current_kind
  `;
  for (const p of pulses) {
    const d = byDevice.get(p.device_id);
    if (!d) continue;
    const key = connectionId + ':' + d.id + ':' + p.kind, e = byKey.get(key);
    if (!e) await create(d, p.kind, false, p.detail);
    else {
      const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: {
        last_at: at, quiet_since: at, occurrence_count: { increment: 1 }, summary_pending: true, detail: p.detail } });
      byKey.set(key, updated);
    }
  }
  for (const [key, e] of byKey) {
    if (!key) continue;
    const d = byDevice.get(e.device_id);
    if (!d) continue;
    const isCondition = e.kind === 'LATENCY' || e.kind === 'COMMUNICATION';
    // Ausência e estado desconhecido nunca confirmam recuperação.
    const watch = currentWatches.get(d.id);
    if (isCondition && e.condition_active && watch && e.detail?.startsWith('Latência UISP indisponível') &&
      watch.last_latency_ms != null && !latencyEvidence(watch, at).startsWith('Latência UISP indisponível')) {
      const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: {
        detail: latencyEvidence(watch, at), summary_pending: true } });
      byKey.set(key, updated);
    }
    const confirmed = d.state === 'online' && !!watch && watch.current_kind !== e.kind;
    if (isCondition && e.condition_active && confirmed) {
      const diagnostic = diagnostics.get(d.id);
      const watchState = currentWatches.get(d.id);
      const conclusion = e.kind === 'COMMUNICATION' ? diagnostic?.restart === true
        ? 'Reinicialização provável pelo uptime.' : diagnostic?.restart === false
          ? 'Sem reinicialização detectada; perda de comunicação observada. Causa não confirmada.'
          : 'Causa da perda de comunicação não confirmada.' : null;
      const detail = [watchState ? latencyEvidence(watchState, at) : null,
        conclusion].filter(Boolean).join(' ');
      const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: {
        condition_active: false, quiet_since: at, summary_pending: true, detail } });
      byKey.set(key, updated);
    }
  }
  for (const e of byKey.values()) {
    const d = byDevice.get(e.device_id);
    if (!d) continue;
    const close = !e.condition_active && !!e.quiet_since && at.getTime() - e.quiet_since.getTime() >= SUMMARY_MS;
    if (e.next_summary_at > at) {
      if (close && !e.summary_pending) await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: { closed_at: at, active_key: null } });
      continue;
    }
    if (e.summary_pending) {
      const prior = e.message;
      const delta = Math.max(0, e.occurrence_count - e.reported_count);
      const message = alertEpisodeMessage(e.device_name, e.kind, e.first_at, e.occurrence_count, e.condition_active, e.detail);
      const updated = await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: {
        message, reported_count: e.occurrence_count, reported_active: e.condition_active, summary_pending: false,
        revision: { increment: 1 }, next_summary_at: new Date(at.getTime() + SUMMARY_MS),
        ...(close ? { closed_at: at, active_key: null } : {}) } });
      emit(updated, d, prior, delta);
    } else if (close) await tx.ispRadioAlertEpisode.update({ where: { id: e.id }, data: { closed_at: at, active_key: null } });
  }
  if (emitted.length) {
    await tx.ispRadioHealthEvent.createMany({ data: emitted.map(({ revision, delta, ...event }) => ({
      ...event, connection_id: connectionId })) });
    const notifications = emitted.flatMap(e => routes.map(r => ({ route_id: r.id, site_id: 'episode:' + e.episode_id,
      revision: e.revision, body: (e.revision === 1 ? '🔴 ' : '🟠 ') + e.message +
        (e.delta ? '\nMais ' + e.delta + ' ocorrência(s) desde o aviso anterior.' : '') })));
    if (notifications.length) await tx.ispWhatsappGroupEvent.createMany({ data: notifications });
  }
}
