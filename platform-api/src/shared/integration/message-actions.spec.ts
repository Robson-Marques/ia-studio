import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { messageWithActions, splitMessageActions, whatsappPlainLinks } from './message-actions';
import { NivooWhatsappClient } from './nivoo-whatsapp.client';
import { sendWahaUrlButton } from './waha.client';

test('converte ação comercial e boleto em mensagens com URL e rótulo', () => {
  assert.deepEqual(messageWithActions({ kind: 'text', body: 'Fale com o comercial.\n[Chamar comercial](https://wa.me/5527998250025)' }), {
    kind: 'cta_url', body: 'Fale com o comercial.', cta: { text: 'Chamar comercial', url: 'https://wa.me/5527998250025' },
  });
  const parts = splitMessageActions({ kind: 'text', body: 'Título 1\n[Baixar boleto](https://example.org/1)\n\nTítulo 2\n[Baixar boleto](https://example.org/2)' });
  assert.equal(parts.length, 2);
  assert.equal(parts[0].kind, 'cta_url');
  assert.equal(parts[1].kind, 'cta_url');
  assert.equal(whatsappPlainLinks('[Baixar boleto](https://example.org/1)'), 'Baixar boleto: https://example.org/1');
});

test('solicita botão de URL à WAHA e mensagem interativa à Central', async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
    return new Response(JSON.stringify({ id: 'sent', job_id: 'job', connection_id: 'conn' }), { status: 200 });
  };
  try {
    await sendWahaUrlButton({ apiUrl: 'https://waha.example.org', apiKey: 'test', session: 'test' }, '5527998250025', 'Comercial', 'Chamar comercial', 'https://wa.me/5527998250025');
    const central = new NivooWhatsappClient({ installationId: 'test', internalKey: 'test' });
    await central.sendCtaUrl('conn', '5527998250025', 'Comercial', 'Chamar comercial', 'https://wa.me/5527998250025');
    assert.match(calls[0].url, /\/api\/sendButtons$/);
    assert.deepEqual(calls[0].body.buttons, [{ type: 'url', text: 'Chamar comercial', url: 'https://wa.me/5527998250025' }]);
    assert.deepEqual(calls[1].body.interactive, {
      type: 'cta_url', body: { text: 'Comercial' },
      action: { name: 'cta_url', parameters: { display_text: 'Chamar comercial', url: 'https://wa.me/5527998250025' } },
    });
  } finally { globalThis.fetch = original; }
});
