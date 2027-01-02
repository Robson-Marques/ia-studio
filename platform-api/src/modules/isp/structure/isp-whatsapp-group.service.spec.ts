import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IspWhatsappGroupService } from './isp-whatsapp-group.service';

function withSendLease(db: any) {
  db.ispRadioOsFollowup = { findMany: async () => [] };
  let lease: { next_send_at: Date } | null = null;
  db.$queryRaw = async () => [{ locked: true }];
  db.ispWhatsappSendLease = { findUnique: async () => lease, upsert: async ({ create, update }: any) => {
    lease = lease ? update : create;
  } };
  db.$transaction = async (fn: any) => fn(db);
  return () => { lease = null; };
}

test('cadastra grupo por ID sem depender da listagem WAHA e só envia teste com confirmação', async () => {
  const routes: any[] = [];
  const sends: any[] = [];
  const db: any = { ispWhatsappGroupRoute: {
    findUnique: async () => null,
    create: async ({ data }: any) => { routes.push({ ...data, id: 'r' }); },
    findFirst: async () => routes[0], findMany: async () => routes,
  }, ispWhatsappGroupEvent: { findMany: async () => [] }, ispRadioOsFollowup: { findMany: async () => [] } };
  const connections: any = { findById: async (id: string) => id === 'u'
    ? { status: 'ACTIVE', provider_key: 'uisp' } : { status: 'ACTIVE', provider_key: 'whatsapp-waha' } };
  const integration: any = { execute: async (_id: string, op: string, args: any) => {
    assert.equal(op, 'sendText'); sends.push(args); return { wamid: 'test-id' };
  } };
  const service = new IspWhatsappGroupService(db, connections, integration);
  await service.add('u', { whatsapp_id: 'w', chat_id: '123@g.us', manual: true, group_name: 'Alertas' });
  assert.equal(routes[0].chat_id, '123@g.us');
  assert.equal(sends.length, 0);
  await assert.rejects(() => service.test('u', 'r', false));
  await service.test('u', 'r', true);
  assert.equal(sends[0].to, '123@g.us');
});

test('envio incerto bloqueia o próximo aviso até confirmação humana', async () => {
  const route = { id: 'r', uisp_id: 'u', whatsapp_id: 'w', chat_id: '123@g.us', enabled: true };
  const events: any[] = [1, 2].map((n) => ({ id: String(n), route_id: 'r', site_id: 'ap:s',
    revision: n, status: 'PENDING', body: n === 2 ? '🟢 Rádio online' : 'aviso ' + n, route, created_at: new Date(n * 1000) }));
  const sends: any[] = [];
  const db: any = { ispWhatsappGroupRoute: { findMany: async () => [route] }, ispWhatsappGroupEvent: {
    updateMany: async ({ where, data }: any) => {
      const matches = events.filter((e) => (!where.id || e.id === where.id) &&
        (!where.site_id || e.site_id.startsWith(where.site_id.startsWith)) &&
        (!where.body || (where.body.contains ? String(e.body ?? '').includes(where.body.contains)
          : String(e.body ?? '').startsWith(where.body.startsWith))) &&
        (!where.NOT || where.NOT.every((c: any) => !e.site_id.startsWith(c.site_id.startsWith))) &&
        (!where.status || e.status === where.status) && (!where.started_at || e.started_at < where.started_at.lt) &&
        (!where.route || where.route.enabled === undefined || e.route.enabled === where.route.enabled));
      matches.forEach((e) => Object.assign(e, data));
      return { count: matches.length };
    },
    findMany: async ({ where }: any) => where.status ? events.filter((e) => e.status === where.status) : events,
    count: async ({ where }: any) => where.status === 'SENDING' ? events.filter(e => e.status === 'SENDING').length
      : events.filter((e) => e.revision < where.revision.lt && where.status.in.includes(e.status)).length,
  } };
  const connections: any = { findById: async () => ({ status: 'ACTIVE', provider_key: 'whatsapp-waha',
    config: { allow_automations: 'sim' } }) };
  const integration: any = { execute: async (_id: string, _op: string, args: any) => {
    sends.push(args);
    if (sends.length === 1) throw new Error('Timeout');
    return { wamid: 'message-2' };
  } };
  const service = new IspWhatsappGroupService(db, connections, integration);
  const expire = withSendLease(db);
  await service.process();
  assert.equal(events[0].status, 'UNCERTAIN');
  assert.equal(events[1].status, 'PENDING');
  assert.deepEqual(sends, [{ to: '123@g.us', body: 'aviso 1' }]);
  await service.retry('u', '1', true, true);
  // A confirmação persistida libera a sequência.
  assert.equal(events[0].status, 'SENT');
  await service.process();
  assert.equal(events[1].status, 'PENDING');
  expire();
  await service.process();
  assert.equal(events[1].status, 'SENT');
  assert.equal(sends.length, 2);
  assert.equal(sends[1].body, '🟢 Rádio online');
});

test('teste aceito sem ID não vira erro interno nem dispara um segundo envio', async () => {
  let sends = 0;
  const db: any = { ispWhatsappGroupRoute: { findFirst: async () => ({ whatsapp_id: 'w', chat_id: '123@g.us' }) } };
  const connections: any = { findById: async () => ({ status: 'ACTIVE', provider_key: 'whatsapp-waha' }) };
  const integration: any = { execute: async () => { sends++; return { wamid: null }; } };
  const service = new IspWhatsappGroupService(db, connections, integration);
  assert.deepEqual(await service.test('u', 'r', true), { accepted: true, messageIdConfirmed: false });
  assert.equal(sends, 1);
});

test('aceite WAHA sem ID libera a normalização sem reenviar a queda', async () => {
  const route = { id: 'r', whatsapp_id: 'w', chat_id: '123@g.us', enabled: true };
  const events: any[] = [
    { id: '1', route_id: 'r', site_id: 'site:s', revision: 1, status: 'UNCERTAIN',
      error: 'WhatsApp não confirmou o identificador da mensagem.', route },
    { id: '2', route_id: 'r', site_id: 'site:s', revision: 2, status: 'PENDING', body: 'POP online', route },
  ];
  const db: any = { ispWhatsappGroupEvent: {
    updateMany: async ({ where, data }: any) => {
      const matches = events.filter((e) => (!where.id || e.id === where.id) &&
        (!where.site_id || e.site_id.startsWith(where.site_id.startsWith)) &&
        (!where.status || e.status === where.status) && (!where.error || e.error === where.error) &&
        (!where.route || where.route.enabled === undefined || where.route.enabled === route.enabled) &&
        (!where.started_at || (e.started_at && e.started_at < where.started_at.lt)));
      matches.forEach((e) => Object.assign(e, data)); return { count: matches.length };
    },
    findMany: async () => events.filter((e) => e.status === 'PENDING'),
    count: async ({ where }: any) => where.status === 'SENDING' ? events.filter(e => e.status === 'SENDING').length
      : events.filter((e) => e.revision < where.revision.lt && where.status.in.includes(e.status)).length,
  } };
  const connections: any = { findById: async () => ({ status: 'ACTIVE', provider_key: 'whatsapp-waha' }) };
  const sends: any[] = [];
  const integration: any = { execute: async (_id: string, _op: string, args: any) => {
    sends.push(args); return { wamid: null };
  } };
  withSendLease(db);
  await new IspWhatsappGroupService(db, connections, integration).process();
  assert.equal(events[0].status, 'SENT');
  assert.equal(events[1].status, 'SENT');
  assert.deepEqual(sends, [{ to: '123@g.us', body: 'POP online' }]);
});
