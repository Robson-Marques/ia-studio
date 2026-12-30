import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { analyzeUispStructure, uispDeviceStatus } from './uisp-structure';

test('captura endereço e coordenadas de description no site UISP', () => {
  const result = analyzeUispStructure([{ id: 's', identification: { name: 'POP' },
    description: { address: 'Nepal', location: { latitude: 27.986065, longitude: 86.922623 } } }], []);
  assert.equal(result.sites[0].address, 'Nepal');
  assert.equal(result.sites[0].latitude, '27.986065');
  assert.equal(result.sites[0].longitude, '86.922623');
  const fallback = analyzeUispStructure([{ id: 's', identification: { name: 'POP' },
    description: { location: { latitude: null, longitude: 999 } },
    location: { latitude: 0, longitude: -41 } }], []);
  assert.equal(fallback.sites[0].latitude, '0');
  assert.equal(fallback.sites[0].longitude, '-41');
});

test('agrupa equipamentos por site e separa estados e tags explícitas', () => {
  const result = analyzeUispStructure([
    { id: 's1', identification: { name: 'Torre Centro', status: 'active', type: 'site' }, tags: ['Centro'] },
    { id: 's2', identification: { name: 'Torre Norte', status: 'disconnected' } },
  ], [
    { identification: { id: 'd1', name: 'AP', status: 'disconnected', site: { id: 's1' } }, tags: ['Rádio'] },
    { identification: { id: 'd2', status: 'active', site: { id: 's1' } } },
    { identification: { id: 'd3', status: 'disabled', site: { id: 's2' } } },
    { identification: { id: 'd4', status: 'unexpected' } },
  ]);
  assert.deepEqual(result.counts, { sites: 2, sites_offline: 1, devices: 4, online: 1, offline: 1, inactive: 1, unknown: 1 });
  assert.equal(result.tags_available, true);
  assert.deepEqual(result.sites[0].tags, ['Centro']);
  assert.deepEqual(result.sites[0].devices[0].tags, ['Rádio']);
  assert.equal(result.unassigned[0].id, 'd4');
});

test('não transforma respostas inválidas ou IDs duplicados em rede saudável', () => {
  assert.throws(() => analyzeUispStructure({}, []));
  assert.throws(() => analyzeUispStructure([], [{}]));
  assert.throws(() => analyzeUispStructure([], [{ identification: { id: 'd' } }, { identification: { id: 'd' } }]));
  assert.equal(analyzeUispStructure([], []).tags_available, false);
});

test('identifica rádios sem incluir equipamentos cabeados', () => {
  const result = analyzeUispStructure([], [
    { identification: { id: 'r1', category: 'wireless', status: 'disconnected' } },
    { identification: { id: 's1', category: 'wired', type: 'eswitch', status: 'disconnected' } },
    { identification: { id: 'r2', type: 'airFiber', status: 'active' } },
  ]);
  assert.deepEqual(result.unassigned.map((d) => d.is_radio), [true, false, true]);
});

test('usa o overview operacional e preserva equipamentos desativados', () => {
  assert.equal(uispDeviceStatus({ status: 'active' }, { status: 'disconnected' }).state, 'offline');
  assert.equal(uispDeviceStatus({ status: 'disconnected' }, { status: 'active' }).state, 'online');
  assert.equal(uispDeviceStatus({ status: 'disconnected' }, { status: 'active' }).status_source, 'overview');
  assert.equal(uispDeviceStatus({}, { status: 'offline' }).state, 'offline');
  assert.equal(uispDeviceStatus({}, { status: 'online' }).state, 'online');
  assert.equal(uispDeviceStatus({ status: 'active' }, { status: 'unknown' }).state, 'unknown');
  assert.equal(uispDeviceStatus({ status: 'disabled' }, { status: 'active' }).state, 'inactive');
  assert.equal(uispDeviceStatus({ status: 'active' }, {}).state, 'online');
});

test('conta os dois rádios desconectados mesmo quando o site e a identificação divergem', () => {
  const result = analyzeUispStructure([{ id: 's', identification: { status: 'disconnected' } }], [
    { identification: { id: 'r1', status: 'active', site: { id: 's' } }, overview: { status: 'disconnected', lastSeen: 1700000000000 } },
    { identification: { id: 'r2', site: { id: 's' } }, overview: { status: 'offline' } },
  ]);
  assert.equal(result.counts.offline, 2);
  assert.equal(result.counts.online, 0);
  assert.equal(result.sites[0].devices[0].last_seen, '2023-11-14T22:13:20.000Z');
  assert.equal(result.sites[0].devices[0].overview_status, 'disconnected');
});
