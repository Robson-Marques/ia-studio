import { randomUUID } from 'crypto';
import type { Prisma } from '@prisma/client';
import type { RadioObservation } from './isp-radio-monitor.repository';
import { Diagnostic, diagnosticText, healthChanges, NetworkTopology, radioDiagnostic, TelemetrySample } from './uisp-telemetry';

export async function reconcileRadioTelemetry(tx: Prisma.TransactionClient, connectionId: string, at: Date,
  devices: RadioObservation[], topology?: NetworkTopology) {
  const stored = await tx.ispRadioTelemetry.findMany({ where: { connection_id: connectionId } });
  const previous = new Map(stored.map((s) => [s.device_id, s]));
  const contexts = new Map<string, Diagnostic>();
  const updates: Array<Record<string, unknown>> = [];
  const events: Array<{ id: string; connection_id: string; device_id: string; device_name: string;
    site_id: string | null; site_name: string | null; kind: string; message: string; observed_at: Date }> = [];
  for (const device of devices) {
    if (device.state !== 'online' && device.state !== 'offline') continue;
    let old = previous.get(device.id) as TelemetrySample | undefined;
    const emptyMetrics = { uptime: null, power: null, batteryTime: null, ports: [] };
    if (device.state === 'offline' && device.latency) {
      old = { last_state: old?.last_state ?? 'unknown', last_online_at: old?.last_online_at ?? null,
        metrics: { ...(old?.metrics as object ?? emptyMetrics), latency: device.latency } };
    }
    const current = device.state === 'online' && (device.metrics || device.latency)
      ? { ...(device.metrics ?? emptyMetrics), ...(device.latency ? { latency: device.latency } : {}) } : null;
    const context = radioDiagnostic(old, current, at, topology?.devices[device.id]);
    contexts.set(device.id, context);
    if (old?.last_state === 'online' && device.state === 'online' && current) {
      const changes = healthChanges(context);
      if (changes.length) {
        const date = at.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        events.push({ id: randomUUID(), connection_id: connectionId, device_id: device.id, device_name: device.name,
          site_id: device.site_id, site_name: device.site_name, kind: changes[0].kind,
          message: [device.name, ['Alteração detectada em ' + date, ...diagnosticText(context, 'UP').split('\n')]
            .filter(Boolean).join(' | ')].join('\n'),
          observed_at: at });
      }
    }
    if (!current && !old) continue;
    updates.push({ connection_id: connectionId, device_id: device.id, last_state: device.state,
      last_online_at: current ? at.toISOString() : old?.last_online_at?.toISOString() ?? null,
      metrics: current ?? old?.metrics ?? null, observed_at: at.toISOString() });
  }
  if (updates.length) {
    // Uma operação em lote evita uma gravação por equipamento a cada minuto.
    await tx.$executeRaw`
      INSERT INTO isp_radio_telemetry (connection_id, device_id, last_state, last_online_at, metrics, observed_at)
      SELECT connection_id, device_id, last_state, last_online_at, metrics, observed_at
      FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb)
        AS x(connection_id text, device_id text, last_state text, last_online_at timestamp, metrics jsonb, observed_at timestamp)
      ON CONFLICT (connection_id, device_id) DO UPDATE SET
        last_state = EXCLUDED.last_state, last_online_at = EXCLUDED.last_online_at,
        metrics = EXCLUDED.metrics, observed_at = EXCLUDED.observed_at
    `;
  }
  if (events.length) {
    await tx.ispRadioHealthEvent.createMany({ data: events });
    const routes = await tx.ispWhatsappGroupRoute.findMany({ where: { uisp_id: connectionId, enabled: true } });
    const notifications = events.flatMap((event) => routes.map((route) => ({
      route_id: route.id, site_id: 'health:' + event.id, revision: 1, body: '🟠 ' + event.message,
    })));
    if (notifications.length) await tx.ispWhatsappGroupEvent.createMany({ data: notifications });
  }
  return contexts;
}
