import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { RadioObservation } from './isp-radio-monitor.repository';
import { networkIncidentObservations } from './isp-pop.logic';
import { analyzeUispStructure, isNamedAp } from './uisp-structure';
import { radioEventText } from './isp-radio-ticket.logic';

const ap = (id: string, state: RadioObservation['state']): RadioObservation => ({
  id, name: 'AP ' + id, state, model: '', type: '', tags: [], last_seen: null,
  is_radio: true, is_ap: true, site_id: 's1', site_name: 'POP Centro',
});

test('preserva nomes e identifica AP pelo nome existente', () => {
  for (const name of ['AP Centro', 'ap-01', 'AP']) assert.equal(isNamedAp(name), true);
  for (const name of ['CLEAN 01', 'PTP Centro', 'POP Centro', 'APEX']) assert.equal(isNamedAp(name), false);
  const result = analyzeUispStructure([{ id: 's1', identification: { name: 'POP Centro' } }], [
    { identification: { id: 'a', name: 'AP Centro', site: { id: 's1' } } },
  ]);
  assert.equal(result.sites[0].name, 'POP Centro');
  assert.equal(result.sites[0].devices[0].name, 'AP Centro');
  assert.equal(result.sites[0].devices[0].is_ap, true);
});

test('distingue queda de AP e POP inteiro sem assumir estados desconhecidos', () => {
  const a = ap('a', 'offline'), b = ap('b', 'offline');
  const all = networkIncidentObservations([a, b, { ...ap('ptp', 'offline'), is_ap: false }]);
  assert.equal(all.length, 4);
  assert.equal(all.find((r) => r.kind === 'POP')?.state, 'offline');
  assert.equal(all.filter((r) => r.kind === 'DEVICE' && r.ticket_suppressed).length, 0);
  assert.equal(all.find((r) => r.kind === 'POP')?.ticket_suppressed, true);
  const partial = networkIncidentObservations([a, { ...b, state: 'online' }]);
  assert.equal(partial.find((r) => r.kind === 'POP')?.state, 'online');
  assert.equal(partial[0].ticket_suppressed, false);
  const unknown = networkIncidentObservations([a, { ...b, state: 'unknown' }]);
  assert.equal(unknown.find((r) => r.kind === 'POP')?.state, 'unknown');
  const ptp = { ...ap('ptp', 'online'), name: 'PTP Centro', is_ap: false };
  const backhaulUp = networkIncidentObservations([a, { ...b, state: 'offline' }, ptp]);
  assert.equal(backhaulUp.find((r) => r.kind === 'POP')?.state, 'online');
  assert.equal(backhaulUp[0].ticket_suppressed, false);
  assert.equal(networkIncidentObservations([a]).some((r) => r.state === 'offline' && r.kind === 'POP'), false);
  assert.equal(networkIncidentObservations([{ ...a, site_name: 'Escritório' }, { ...b, site_name: 'Escritório' }])
    .find((r) => r.kind === 'POP')?.name, 'Escritório');
});

test('descrição de chamado identifica o escopo e o POP original', () => {
  const incident = { id: 'i', device_name: 'AP Centro', site_name: 'POP Centro', opened_at: new Date(), resolved_at: null };
  assert.match(radioEventText({ ...incident, kind: 'AP' }, 'DOWN', null), /^AP Centro\nQueda detectada em /);
  assert.match(radioEventText({ ...incident, kind: 'POP' }, 'DOWN', null), /^AP Centro\nQueda detectada em /);
  assert.match(radioEventText({ ...incident, kind: 'DEVICE' }, 'DOWN', null), /^AP Centro\nQueda detectada em /);
});
