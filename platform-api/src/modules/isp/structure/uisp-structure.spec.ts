import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { analyzeUispStructure } from './uisp-structure';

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
