import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { RadioObservation } from './isp-radio-monitor.repository';
import { groupAlertText, networkAlertStates } from './isp-whatsapp-group.logic';
import { reconcileWhatsappGroups } from './isp-whatsapp-group.reconcile';
import { normalizeWahaChatId } from '../../../shared/integration/waha.client';

const device = (state: RadioObservation['state'], id = 'r1', name = 'AP Centro'): RadioObservation => ({
  id, name, model: '', type: '', state, is_radio: true, tags: [], last_seen: null,
  site_id: 's1', site_name: 'POP Centro',
});

test('usa nomes originais de qualquer equipamento e site, sem exigir prefixo', () => {
  const states = networkAlertStates([device('offline'), device('online', 'r2', 'Switch sala'),
    device('unknown', 'r3', 'PTP')], [{ id: 's1', name: 'POP Centro', state: 'offline' }]);
  assert.deepEqual(states.map((s) => [s.name, s.state]), [
    ['AP Centro', 'DOWN'], ['Switch sala', 'UP'], ['POP Centro', 'DOWN'],
  ]);
  assert.match(groupAlertText('Switch sala', 'DOWN', new Date(), null, 'POP Centro'), /Switch sala offline\nSite: POP Centro/);
});

test('identificadores de grupo são preservados no envio WAHA', () => {
  assert.equal(normalizeWahaChatId('12345@g.us'), '12345@g.us');
  assert.equal(normalizeWahaChatId('123-456@g.us'), '123-456@g.us');
  assert.equal(normalizeWahaChatId('5511999999999'), '5511999999999@c.us');
});

test('avisa transições sem repetir e preserva estado legado de AP', async () => {
  const states = new Map<string, any>([['ap:r1', { site_id: 'ap:r1', state: 'DOWN', down_at: new Date(0), revision: 1 }]]);
  const events: any[] = [];
  const tx: any = {
    ispWhatsappGroupRoute: { findMany: async () => [{ id: 'g1' }] },
    ispWhatsappSiteState: {
      findMany: async () => [...states.values()],
      upsert: async ({ create, update }: any) => {
        const old = states.get(create.site_id);
        states.set(create.site_id, old ? { ...old, ...update } : create);
      },
    },
    ispWhatsappGroupEvent: { create: async ({ data }: any) => { events.push(data); } },
  };
  const at = new Date(120000);
  await reconcileWhatsappGroups(tx, 'u', at, [device('online'), device('offline', 'r2', 'Switch sala')]);
  await reconcileWhatsappGroups(tx, 'u', at, [device('online'), device('offline', 'r2', 'Switch sala')]);
  await reconcileWhatsappGroups(tx, 'u', at, [device('unknown'), device('online', 'r2', 'Switch sala')]);
  assert.equal(events.length, 3);
  assert.match(events[0].body, /AP Centro comunicação restabelecida/);
  assert.match(events[1].body, /Switch sala sem comunicação com UISP/);
  assert.match(events[2].body, /Switch sala comunicação restabelecida/);
  assert.equal(events[0].revision, 2);
  assert.equal(events[1].revision, 1);
  assert.equal(events[2].revision, 2);
  assert.equal(states.get('ap:r1').state, 'UP');
  await reconcileWhatsappGroups(tx, 'u', at, [device('offline', 'r2', 'Switch sala')]);
  assert.equal(events.length, 4);
  assert.match(events[3].body, /Switch sala sem comunicação com UISP/);
});

test('normaliza POP com cadastro active sem conectividade explícita, inclusive vínculo legado', async () => {
  const states = new Map<string, any>([['s1', { site_id: 's1', state: 'DOWN', down_at: new Date(0), revision: 1 }]]);
  const events: any[] = [];
  const tx: any = {
    ispWhatsappGroupRoute: { findMany: async () => [{ id: 'g' }] },
    ispWhatsappSiteState: { findMany: async () => [...states.values()],
      upsert: async ({ create, update }: any) => {
        const old = states.get(create.site_id);
        states.set(create.site_id, old ? { ...old, ...update } : create);
      } },
    ispWhatsappGroupEvent: { create: async ({ data }: any) => { events.push(data); } },
  };
  const sites = [{ id: 's1', name: 'POP Centro', state: 'unknown' as const }];
  await reconcileWhatsappGroups(tx, 'u', new Date(60000), [device('online'), device('unknown', 'r2')], sites);
  assert.equal(events.length, 0);
  await reconcileWhatsappGroups(tx, 'u', new Date(120000), [device('online'), device('online', 'r2')], sites);
  await reconcileWhatsappGroups(tx, 'u', new Date(180000), [device('online'), device('online', 'r2')], sites);
  assert.equal(events.length, 1);
  assert.equal(events[0].site_id, 's1');
  assert.equal(events[0].revision, 2);
  assert.match(events[0].body, /🟢 POP Centro online/);
  assert.match(events[0].body, /2min 0s/);
});

test('site ativo não confirma retorno quando há estados desconhecidos ou offline', () => {
  const sites = [{ id: 's1', name: 'POP Centro', state: 'unknown' as const }];
  const pop = (devices: RadioObservation[]) => networkAlertStates(devices, sites).find((s) => s.id === 'site:s1');
  assert.equal(pop([device('offline'), device('offline', 'r2')])?.state, 'DOWN');
  assert.equal(pop([device('online'), device('offline', 'r2')]), undefined);
  assert.equal(pop([device('online'), device('unknown', 'r2')]), undefined);
  assert.equal(pop([device('online'), device('online', 'r2')])?.state, 'UP');
});
