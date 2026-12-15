import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { deleteWahaSession, ensureWahaSession, WahaRefs } from './waha.client';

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
