import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { RadioObservation } from './isp-radio-monitor.repository';
import { groupAlertText, siteRadioStates } from './isp-whatsapp-group.logic';
import { reconcileWhatsappGroups } from './isp-whatsapp-group.reconcile';
import { normalizeWahaChatId } from '../../../shared/integration/waha.client';

const radio = (state: RadioObservation['state'], id = 'r1'): RadioObservation => ({
  id, name: 'AP ' + id, model: 'LiteBeam', type: 'airMax', state, is_radio: true, is_ap: true, tags: [],
  last_seen: null, site_id: 's1', site_name: 'POP',
});

test('avisos são individuais por AP com vínculo ao POP e estado conhecido', () => {
  assert.deepEqual(siteRadioStates([radio('offline'), radio('offline', 'r2')]),
    [{ id: 'ap:r1', name: 'AP r1 | POP', state: 'DOWN', count: 1 },
      { id: 'ap:r2', name: 'AP r2 | POP', state: 'DOWN', count: 1 }]);
  assert.deepEqual(siteRadioStates([radio('online'), radio('unknown', 'r2')]),
    [{ id: 'ap:r1', name: 'AP r1 | POP', state: 'UP', count: 1 }]);
  assert.deepEqual(siteRadioStates([{ ...radio('offline'), is_ap: false }]), []);
  assert.deepEqual(siteRadioStates([radio('inactive')]), []);
  assert.equal(siteRadioStates([radio('online'), radio('inactive', 'r2')])[0].state, 'UP');
});

test('identificadores de grupo são preservados no envio WAHA', () => {
  assert.equal(normalizeWahaChatId('12345@g.us'), '12345@g.us');
  assert.equal(normalizeWahaChatId('123-456@g.us'), '123-456@g.us');
  assert.equal(normalizeWahaChatId('5511999999999'), '5511999999999@c.us');
});

test('gera um aviso por transição, sem repetir em coletas iguais', async () => {
  const states: any[] = [];
  const events: any[] = [];
  const tx: any = {
    ispWhatsappGroupRoute: { findMany: async () => [{ id: 'g1' }] },
    ispWhatsappSiteState: {
      findMany: async () => states,
      upsert: async ({ create, update }: any) => {
        if (states.length) Object.assign(states[0], update); else states.push(create);
      },
    },
    ispWhatsappGroupEvent: { create: async ({ data }: any) => { events.push(data); } },
  };
  const at = new Date('2026-01-01T12:00:00Z');
  await reconcileWhatsappGroups(tx, 'u', at, [radio('online')]);
  await reconcileWhatsappGroups(tx, 'u', at, [radio('offline')]);
  await reconcileWhatsappGroups(tx, 'u', at, [radio('offline')]);
  await reconcileWhatsappGroups(tx, 'u', new Date(at.getTime() + 60000), [radio('unknown')]);
  await reconcileWhatsappGroups(tx, 'u', new Date(at.getTime() + 120000), [radio('online')]);
  assert.equal(events.length, 2);
  assert.deepEqual(events.map((e) => e.revision), [1, 2]);
  assert.match(events[0].body, /AP offline/);
  assert.match(events[1].body, /Duração observada: 2min/);
  assert.match(groupAlertText('POP', 'UP', at, null, 2), /AP online/);
});
