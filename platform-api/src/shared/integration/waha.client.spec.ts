import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { deleteWahaSession, ensureWahaSession, listWahaGroups, refreshWahaGroups, WahaRefs } from './waha.client';

const refs: WahaRefs = {
  apiUrl: 'http://waha.test',
  apiKey: 'test-key',
  session: 'iastudio-test-connection',
};

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

test('sessão NOWEB nova nasce com Store e sincronização completa ligados', async () => {
  const originalFetch = globalThis.fetch;
  let createPayload: Record<string, unknown> = {};
  globalThis.fetch = async (_input, init = {}) => {
    if (init.method === 'POST') {
      createPayload = JSON.parse(String(init.body)) as Record<string, unknown>;
      return response({ name: refs.session, status: 'SCAN_QR_CODE' });
    }
    return response({ message: 'not found' }, 404);
  };

  try {
    await ensureWahaSession(refs, 'http://api.test/webhook', 'webhook-secret');
    const config = createPayload['config'] as Record<string, unknown>;
    const noweb = config['noweb'] as Record<string, unknown>;
    const store = noweb['store'] as Record<string, unknown>;
    assert.equal(store['enabled'], true);
    assert.equal(store['fullSync'], true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('reconciliar uma sessão existente preserva Store desligado até a ação explícita', async () => {
  const originalFetch = globalThis.fetch;
  let updatePayload: Record<string, unknown> = {};
  globalThis.fetch = async (_input, init = {}) => {
    if (init.method === 'PUT') {
      updatePayload = JSON.parse(String(init.body)) as Record<string, unknown>;
      return response({ name: refs.session, status: 'WORKING' });
    }
    return response({
      name: refs.session,
      status: 'WORKING',
      config: { noweb: { store: { enabled: false, fullSync: false } } },
    });
  };

  try {
    await ensureWahaSession(refs, 'http://api.test/webhook', 'webhook-secret');
    const config = updatePayload['config'] as Record<string, unknown>;
    const noweb = config['noweb'] as Record<string, unknown>;
    const store = noweb['store'] as Record<string, unknown>;
    assert.equal(store['enabled'], false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('excluir uma sessão WAHA ausente é idempotente', async () => {
  const originalFetch = globalThis.fetch;
  let method = '';
  globalThis.fetch = async (_input, init = {}) => {
    method = init.method ?? 'GET';
    return response({ message: 'not found' }, 404);
  };

  try {
    await deleteWahaSession(refs);
    assert.equal(method, 'DELETE');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('falha na listagem informa códigos e estado sem expor a resposta privada', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/api/sessions/')) return response({
      name: refs.session, status: 'WORKING', config: { noweb: { store: { enabled: false } } },
    });
    return response({ message: 'private server detail' }, url.includes('/groups?') ? 500 : 404);
  };
  try {
    await assert.rejects(listWahaGroups(refs), (error: Error) => {
      assert.match(error.message, /HTTP 500/);
      assert.match(error.message, /HTTP 404/);
      assert.match(error.message, /WORKING/);
      assert.match(error.message, /desativado/);
      assert.doesNotMatch(error.message, /private server detail/);
      return true;
    });
  } finally { globalThis.fetch = originalFetch; }
});

test('atualização explícita consulta o WAHA antes de listar grupos', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    calls.push((init.method ?? 'GET') + ' ' + url);
    if (url.endsWith('/groups/refresh')) return response(null);
    return response([{ id: '123456@g.us', subject: 'Alertas' }]);
  };
  try {
    assert.deepEqual(await refreshWahaGroups(refs), [{ id: '123456@g.us', name: 'Alertas' }]);
    assert.match(calls[0], /^POST .*\/groups\/refresh$/);
    assert.match(calls[1], /^GET .*\/groups\?/);
  } finally { globalThis.fetch = originalFetch; }
});
