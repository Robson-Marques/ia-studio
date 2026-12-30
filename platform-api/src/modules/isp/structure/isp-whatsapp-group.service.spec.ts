import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IspWhatsappGroupService } from './isp-whatsapp-group.service';

test('envio incerto bloqueia o próximo aviso até confirmação humana', async () => {
  const route = { id: 'r', uisp_id: 'u', whatsapp_id: 'w', chat_id: '123@g.us', enabled: true };
  const events: any[] = [1, 2].map((n) => ({ id: String(n), route_id: 'r', site_id: 'ap:s',
    revision: n, status: 'PENDING', body: 'aviso ' + n, route, created_at: new Date(n * 1000) }));
  const sends: any[] = [];
  const db: any = { ispWhatsappGroupRoute: { findMany: async () => [route] }, ispWhatsappGroupEvent: {
    updateMany: async ({ where, data }: any) => {
      const matches = events.filter((e) => (!where.id || e.id === where.id) &&
        (!where.site_id || !e.site_id.startsWith(where.site_id.not.startsWith)) &&
        (!where.status || e.status === where.status) && (!where.started_at || e.started_at < where.started_at.lt) &&
        (!where.route || where.route.enabled === undefined || e.route.enabled === where.route.enabled));
      matches.forEach((e) => Object.assign(e, data));
      return { count: matches.length };
    },
    findMany: async ({ where }: any) => where.status ? events.filter((e) => e.status === where.status) : events,
    count: async ({ where }: any) => events.filter((e) => e.revision < where.revision.lt &&
      where.status.in.includes(e.status)).length,
  } };
  const connections: any = { findById: async () => ({ status: 'ACTIVE', provider_key: 'whatsapp-waha',
    config: { allow_automations: 'sim' } }) };
  const integration: any = { execute: async (_id: string, _op: string, args: any) => {
    sends.push(args);
    if (sends.length === 1) throw new Error('Timeout');
    return { wamid: 'message-2' };
  } };
  const service = new IspWhatsappGroupService(db, connections, integration);
  await service.process();
  assert.equal(events[0].status, 'UNCERTAIN');
  assert.equal(events[1].status, 'PENDING');
  assert.deepEqual(sends, [{ to: '123@g.us', body: 'aviso 1' }]);
  await service.retry('u', '1', true, true);
  // A confirmação persistida libera a sequência.
  assert.equal(events[0].status, 'SENT');
  await service.process();
  assert.equal(events[1].status, 'SENT');
  assert.equal(sends.length, 2);
});
