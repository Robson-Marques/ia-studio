import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ConnectchatAutoResponderService } from './connectchat-auto-responder.service';

function fixture(body: string, prior?: string, linked = true) {
  const sequence = prior ? '2' : '1';
  const connectionId = '11111111-1111-1111-1111-111111111111';
  const ref = `ixc:${connectionId}:123`;
  const conversation = {
    id: 'conversation', status: 'OPEN', globalIdentityId: 'identity',
    customerRef: linked ? ref : null, lastSequence: sequence, lastCustomerSequence: sequence,
  };
  const messages = [
    ...(prior ? [{ id: 'prior', senderKind: 'CUSTOMER', body: prior, serverSequence: '1', createdAt: new Date().toISOString() }] : []),
    { id: 'current', senderKind: 'CUSTOMER', body, serverSequence: sequence, createdAt: new Date(Date.now() - 5000).toISOString() },
  ];
  const replies: string[] = [];
  let lookups = 0;
  let links = 0;
  let runs = 0;
  const service = Object.assign(Object.create(ConnectchatAutoResponderService.prototype), {
    bootTime: 0,
    logger: { warn: () => undefined },
    settings: { getValue: async () => null, set: async () => undefined },
    cursor: {
      state: () => ({ sequence: '0' }), claim: async () => true,
      complete: async () => undefined, checkpoint: async () => undefined,
    },
    inbox: {
      getMessages: async () => messages,
      contextForAgentPreview: async () => ({ conversation: { ...conversation }, messages, verified: !!conversation.customerRef }),
      autoLinkIdentifiedCustomer: async () => {
        links++;
        conversation.customerRef = ref;
        return { linked: true, customerName: 'Cliente de teste' };
      },
      resolveLinkedCustomer: async () => ({ name: 'Cliente de teste', document: null }),
      setAgentTyping: async () => undefined,
    },
    support: {
      lookupDocument: async () => { lookups++; return { status: 'FOUND', connectionId, customerId: '123', name: 'Cliente de teste' }; },
      byVerifiedConversation: async () => null,
      billingForVerifiedConversation: async () => ({
        available: true, total: 1,
        invoices: [{ valor: '10,00', vencimento: '2026-12-10', link_boleto: 'https://example.com/boleto' }],
      }),
    },
    replyService: { sendReply: async (_id: string, answer: string) => { replies.push(answer); return true; } },
    runner: { run: async () => { runs++; return { status: 'COMPLETED', output: 'Vou verificar sua conexão.' }; } },
  });
  return {
    run: () => service.respond({ id: 'agent', conversation: { debounce_seconds: 1 } }, conversation) as Promise<void>,
    replies, lookups: () => lookups, links: () => links, runs: () => runs,
  };
}

test('CPF e pedido de boleto são atendidos sem pergunta de confirmação', async () => {
  const f = fixture('Meu CPF é 529.982.247-25. Gostaria do meu boleto.');
  await f.run();
  assert.equal(f.lookups(), 1);
  assert.equal(f.runs(), 0);
  assert.equal(f.replies.length, 1);
  assert.match(f.replies[0], /Localizei o cadastro de Cliente de teste/);
  assert.match(f.replies[0], /\[Baixar boleto\]\(https:\/\/example.com\/boleto\)/);
  assert.doesNotMatch(f.replies[0], /confirmar|validar|titular\?/i);
});

test('pedido anterior é retomado quando o cliente envia o CPF', async () => {
  const f = fixture('529.982.247-25', 'Quero meu boleto');
  await f.run();
  assert.equal(f.lookups(), 1);
  assert.match(f.replies[0], /Baixar boleto/);
});

test('documento inválido não associa cadastro', async () => {
  const f = fixture('CPF 111.111.111-11');
  await f.run();
  assert.equal(f.lookups(), 0);
  assert.match(f.replies[0], /inválido/);
});

test('CPF de cadastro ainda não vinculado associa e retoma o boleto sem confirmação', async () => {
  const f = fixture('Meu CPF é 529.982.247-25. Quero meu boleto.', undefined, false);
  await f.run();
  assert.equal(f.lookups(), 1);
  assert.equal(f.links(), 1);
  assert.match(f.replies[0], /Localizei o cadastro de Cliente de teste/);
  assert.match(f.replies[0], /Baixar boleto/);
  assert.doesNotMatch(f.replies[0], /confirmar|validar|titular\?/i);
});
