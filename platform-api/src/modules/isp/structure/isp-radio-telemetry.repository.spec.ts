import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { reconcileRadioTelemetry } from './isp-radio-telemetry.repository';
import { diagnosticText, readRadioMetrics } from './uisp-telemetry';

test('persiste mudanças online uma vez e enfileira IXC e WhatsApp', async () => {
  const start = new Date('2026-12-30T19:00:00Z'), end = new Date('2026-12-30T19:01:00Z');
  const metrics = (speed: string, at: Date) => readRadioMetrics({ overview: { uptime: 1000 + (at.getTime() - start.getTime()) / 1000,
    lastSeen: at.toISOString() }, interfaces: [{ identification: { name: 'eth0', type: 'eth' }, status: { currentSpeed: speed } }] });
  let stored: any = { device_id: 'd', last_state: 'online', last_online_at: start, metrics: metrics('1000-full', start) };
  const health: any[] = [], whatsapp: any[] = [];
  const tx = {
    ispRadioTelemetry: { findMany: async () => stored ? [stored] : [] },
    $executeRaw: async (_sql: TemplateStringsArray, json: string) => {
      const update = JSON.parse(json)[0];
      stored = { ...update, last_online_at: update.last_online_at ? new Date(update.last_online_at) : null };
    },
    ispRadioHealthEvent: { createMany: async ({ data }: any) => health.push(...data) },
    ispWhatsappGroupRoute: { findMany: async () => [{ id: 'route' }] },
    ispWhatsappGroupEvent: { createMany: async ({ data }: any) => whatsapp.push(...data) },
  } as any;
  const device = { id: 'd', name: 'AP original', site_id: 's', site_name: 'POP', state: 'online' as const,
    model: '', type: '', tags: [], last_seen: null, is_radio: true, metrics: metrics('100-full', end) };
  const pulses: any[] = [];
  await reconcileRadioTelemetry(tx, 'conn', end, [device], undefined, pulses);
  assert.equal(pulses.length, 1);
  assert.equal(pulses[0].kind, 'ETHERNET_DEGRADED');
  assert.match(pulses[0].detail, /1000 Mbps FULL → 100 Mbps FULL/);
  assert.equal(health.length, 0);
  assert.equal(whatsapp.length, 0);
  await reconcileRadioTelemetry(tx, 'conn', end, [device], undefined, pulses);
  assert.equal(pulses.length, 1);
  const down = await reconcileRadioTelemetry(tx, 'conn', new Date(end.getTime() + 60000), [{ ...device, state: 'offline',
    latency: { ms: 45, at: end.toISOString() } }]);
  assert.match(diagnosticText(down.get('d'), 'DOWN'), /Amostra de ping UISP: 45 ms/);
  const recovered = await reconcileRadioTelemetry(tx, 'conn', new Date(end.getTime() + 120000), [{ ...device,
    metrics: metrics('10-full', new Date(end.getTime() + 120000)) }]);
  assert.match(recovered.get('d')!.before!.ports[0].mbps.toString(), /100/);
  assert.equal(health.length, 0); // A mudança entra na normalização do incidente.
});
