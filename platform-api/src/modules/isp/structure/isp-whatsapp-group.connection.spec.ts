import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IspWhatsappGroupService } from './isp-whatsapp-group.service';

test('lista WhatsApp ativo mesmo sem permissão global de automações', async () => {
  const connection = { id: 'w', name: 'WhatsApp', provider_key: 'whatsapp-waha', status: 'ACTIVE',
    config: { allow_automations: 'nao' } };
  const connections: any = { findAll: async () => [connection], findById: async () => connection };
  const integration: any = { execute: async () => ({ groups: [{ id: '123@g.us', name: 'Plantão' }] }) };
  const service = new IspWhatsappGroupService({} as never, connections, integration);
  assert.deepEqual(await service.options(), [{ id: 'w', name: 'WhatsApp' }]);
  assert.deepEqual(await service.groups('w'), [{ id: '123@g.us', name: 'Plantão' }]);
});
