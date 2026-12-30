import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IspStructureSyncService } from './isp-structure-sync.service';

type Item = Record<string, any>;
function fixture() {
  const config: Item = { uisp_id: 'u', ixc_id: 'x', filial_id: '1', cidade_id: '2', enabled: true, lease_token: null, lease_until: null };
  const bindings: Item[] = [];
  const remote: Item[] = [];
  const calls: string[] = [];
  let sites: Item[] = [{ id: 's1', name: 'POP A', latitude: null, longitude: null }];
  let failure = false;
  let loseInsertResponse = false;
  const db = {
    ispStructureSyncConfig: {
      findUnique: async () => ({ ...config }),
      updateMany: async ({ where, data }: Item) => {
        if (where.lease_token && where.lease_token !== config.lease_token) return { count: 0 };
        if (where.enabled && !config.enabled) return { count: 0 };
        if (where.lease_until?.gt && (!config.lease_until || config.lease_until <= where.lease_until.gt)) return { count: 0 };
        Object.assign(config, data); return { count: 1 };
      },
    },
    ispStructureBinding: {
      findMany: async ({ where }: Item) => bindings.filter((b) => (!where.uisp_id || b.uisp_id === where.uisp_id) &&
        b.ixc_id === where.ixc_id && (!where.active_key || b.active_key)),
      create: async ({ data }: Item) => {
        const row = { id: 'b' + (bindings.length + 1), state: 'PENDING', missing_count: 0, ixc_structure_id: null, ...data };
        bindings.push(row); return { ...row };
      },
      update: async ({ where, data }: Item) => {
        const row = bindings.find((b) => b.id === where.id)!; Object.assign(row, data); return { ...row };
      },
      updateMany: async ({ where, data }: Item) => {
        for (const row of bindings) if (row.ixc_id === where.ixc_id && row.ixc_structure_id === where.ixc_structure_id && row.state === where.state)
          Object.assign(row, data);
        return { count: 1 };
      },
    },
  };
  const integration = { execute: async (_id: string, op: string, args: Item) => {
    calls.push(op);
    if (op === 'estrutura.listar') {
      if (failure) throw new Error('IXC indisponível');
      return { data: args.id ? remote.filter((r) => r.id === args.id) : remote.map((r) => ({ ...r })), total: remote.length };
    }
    if (op === 'ixc.inserir') {
      const row = { id: String(remote.length + 1), ...args.dados }; remote.push(row);
      if (loseInsertResponse) { loseInsertResponse = false; throw new Error('Resposta perdida'); }
      return { id: row.id };
    }
    if (op === 'ixc.editar') {
      Object.assign(remote.find((r) => r.id === args.id)!, args.dados); return { type: 'success' };
    }
    throw new Error('Operação inesperada');
  } };
  const connections = { findById: async (id: string) => ({ id, provider_key: id === 'u' ? 'uisp' : 'ixc', status: 'ACTIVE' }) };
  const uisp = { analyze: async () => ({ sites: sites.map((s) => ({ ...s })), collected_at: new Date().toISOString() }) };
  const service = new IspStructureSyncService(db as never, connections as never, integration as never, uisp as never);
  return { service, remote, bindings, calls, config, sites: (s: Item[]) => { sites = s; },
    fail: () => { failure = true; }, loseResponse: () => { loseInsertResponse = true; } };
}

test('cria, confirma, inativa após duas ausências e cria nova geração sem reutilizar histórico', async () => {
  const f = fixture();
  assert.equal((await f.service.sync('u')).created, 1);
  assert.equal(f.remote[0].ativo, 'S');
  assert.equal((await f.service.sync('u')).confirmed, 1);
  assert.equal(f.calls.filter((x) => x === 'ixc.editar').length, 0);
  f.sites([]);
  await f.service.sync('u');
  assert.equal(f.remote[0].ativo, 'S');
  await f.service.sync('u');
  assert.equal(f.remote[0].ativo, 'N');
  assert.equal(f.bindings[0].active_key, null);
  f.sites([{ id: 's1', name: 'POP A', latitude: null, longitude: null }]);
  await f.service.sync('u');
  assert.equal(f.remote.length, 2);
  assert.equal(f.remote[0].ativo, 'N');
  assert.equal(f.remote[1].ativo, 'S');
  assert.notEqual(f.bindings[0].ixc_structure_id, f.bindings[1].ixc_structure_id);
});

test('recupera inserção aceita com resposta perdida sem duplicar estrutura', async () => {
  const f = fixture();
  f.loseResponse();
  await f.service.sync('u');
  assert.match(f.config.last_error, /Resposta perdida/);
  assert.equal(f.remote.length, 1);
  assert.equal(f.bindings[0].state, 'PENDING');
  await f.service.sync('u');
  assert.equal(f.remote.length, 1);
  assert.equal(f.bindings[0].state, 'ACTIVE');
  assert.equal(f.bindings[0].ixc_structure_id, '1');
});

test('vincula automaticamente uma estrutura ativa única de mesmo nome', async () => {
  const f = fixture();
  f.remote.push({ id: '7', descricao: 'POP A', ativo: 'S' });
  assert.equal((await f.service.sync('u')).confirmed, 1);
  assert.equal(f.bindings[0].ixc_structure_id, '7');
  assert.equal(f.calls.includes('ixc.inserir'), false);
  assert.equal(f.calls.includes('ixc.editar'), false);
});

test('envia localização UISP e preenche somente campos vazios no IXC', async () => {
  const f = fixture();
  f.sites([{ id: 's1', name: 'POP A', address: 'Rua A', latitude: '-20', longitude: '-40' }]);
  await f.service.sync('u');
  assert.equal(f.remote[0].endereco, 'Rua A');
  assert.equal(f.remote[0].latitude, '-20');
  f.remote[0].endereco = 'Endereço mantido no IXC';
  f.remote[0].longitude = '';
  await f.service.sync('u');
  assert.equal(f.remote[0].endereco, 'Endereço mantido no IXC');
  assert.equal(f.remote[0].longitude, '-40');
});

test('não vincula nomes ambíguos e não reutiliza estruturas inativas', async () => {
  const f = fixture();
  f.remote.push({ id: '7', descricao: 'POP A', ativo: 'S' }, { id: '8', descricao: 'POP A', ativo: 'S' });
  await f.service.sync('u');
  assert.match(f.config.last_error, /mesmo nome/);
  assert.equal(f.bindings.length, 0);
  f.remote.splice(0, 2, { id: '7', descricao: 'POP A', ativo: 'N' });
  assert.equal((await f.service.sync('u')).created, 1);
  assert.equal(f.remote[0].ativo, 'N');
  assert.notEqual(f.bindings[0].ixc_structure_id, '7');
});

test('uma ambiguidade não impede a sincronização dos demais sites', async () => {
  const f = fixture();
  f.sites([{ id: 's1', name: 'POP A' }, { id: 's2', name: 'POP B', latitude: null, longitude: null }]);
  f.remote.push({ id: '7', descricao: 'POP A', ativo: 'S' }, { id: '8', descricao: 'POP A', ativo: 'S' });
  assert.equal((await f.service.sync('u')).created, 1);
  assert.equal(f.bindings[0].site_id, 's2');
  assert.match(f.config.last_error, /mesmo nome/);
});

test('sincronização automática desativada não grava no IXC', async () => {
  const f = fixture();
  f.config.enabled = false;
  assert.deepEqual(await f.service.sync('u', true), { skipped: true, created: 0, confirmed: 0, inactivated: 0, waiting: 0 });
  assert.equal(f.calls.length, 0);
});

test('seletores retornam nomes de filial e cidade com UF e consultam cidade por nome', async () => {
  const requests: Item[] = [];
  const connections = { findById: async () => ({ provider_key: 'ixc', status: 'ACTIVE' }) };
  const integration = { execute: async (_id: string, _operation: string, args: Item) => {
    requests.push(args);
    return { data: args.tabela === 'filial'
      ? [{ id: '1', fantasia: 'Matriz', razao: 'Provedor Ltda', ativo: 'S' }, { id: '2', fantasia: 'Antiga', ativo: 'N' }]
      : [{ id: '235', nome: 'Curitiba', uf: '41', cod_ibge: '4106902' }] };
  } };
  const service = new IspStructureSyncService(null as never, connections as never, integration as never, null as never);
  assert.deepEqual((await service.lookupOptions('x', 'filiais')).options, [{ id: '1', name: 'Matriz · Provedor Ltda' }]);
  assert.deepEqual((await service.lookupOptions('x', 'cidades', 'Curitiba')).options, [{ id: '235', name: 'Curitiba / PR' }]);
  assert.equal(requests[1].qtype, 'cidade.nome');
  assert.equal(requests[1].oper, 'L');
  await service.lookupOptions('x', 'cidades', '', '1', '235');
  assert.equal(requests[2].qtype, 'cidade.id');
  assert.equal(requests[2].query, '235');
  await assert.rejects(service.lookupOptions('x', 'clientes'));
});
