import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IspRadioMonitorRepository, RadioObservation } from './isp-radio-monitor.repository';

test('abre uma vez, mantém em falha ou ausência, resolve online e reabre em nova queda', async () => {
  const incidents: Array<Record<string, any>> = [];
  let monitor: Record<string, any> | null = null;
  const tx = {
    ispWhatsappGroupRoute: { findMany: async () => [] },
    ispRadioTelemetry: { findMany: async () => [] },
    ispRadioAlertWatch: { findMany: async () => [] },
    ispRadioTicket: { findMany: async () => [] },
    ispRadioAlertEpisode: { findMany: async () => [], create: async ({ data }: any) => ({ ...data, id: 'episode', revision: 1 }) },
    ispRadioHealthEvent: { createMany: async () => {} },
    $executeRaw: async () => 0,
    $queryRaw: async () => [{ locked: true }],
    ispRadioMonitor: {
      findUnique: async () => monitor,
      upsert: async ({ create, update }: any) => { monitor = monitor ? { ...monitor, ...update } : create; },
    },
    ispRadioIncident: {
      findMany: async ({ where }: any) => incidents.filter((i) => i.connection_id === where.connection_id && i.status === 'OPEN'),
      createMany: async ({ data }: any) => { for (const row of data) incidents.push({ ...row, id: String(incidents.length + 1) }); },
      updateMany: async ({ where, data }: any) => { for (const row of incidents) if (where.id.in.includes(row.id)) Object.assign(row, data); },
    },
  };
  const prisma = { $transaction: async (fn: (transaction: typeof tx) => unknown) => fn(tx) };
  const repository = new IspRadioMonitorRepository(prisma as never);
  const radio: RadioObservation = { id: 'r1', name: 'AP 1', model: 'LiteBeam', type: 'airMax',
    state: 'offline', is_radio: true, is_ap: true, tags: [], last_seen: null, site_id: 's1', site_name: 'POP Torre' };
  let time = 1000;
  const sync = (radios: RadioObservation[]) => repository.reconcile('uisp1', new Date(time++), radios, {});
  assert.equal((await sync([radio])).opened, 1);
  assert.equal((await sync([radio])).opened, 0);
  assert.equal((await sync([])).resolved, 0);
  assert.equal((await sync([{ ...radio, state: 'unknown' }])).resolved, 0);
  assert.equal((await sync([{ ...radio, state: 'online' }])).resolved, 1);
  assert.equal(incidents[0].status, 'RESOLVED');
  assert.equal(incidents[0].active_key, null);
  assert.equal((await sync([radio])).opened, 1);
  assert.equal(incidents.length, 2);
  assert.equal((await sync([{ ...radio, id: 'recreated' }])).opened, 0);
  assert.equal((await sync([{ ...radio, id: 'recreated', state: 'online' }])).resolved, 1);
  assert.equal(incidents[1].status, 'RESOLVED');
  assert.equal((await repository.reconcile('uisp1', new Date(1), [radio], {})).skipped, true);
});
