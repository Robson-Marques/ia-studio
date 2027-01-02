import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { changedEvidence, followupBody, osSnapshot, parseOsAiSummary, snapshotHash } from './isp-radio-os-followup.logic';
import { IspRadioOsFollowupService } from './isp-radio-os-followup.service';

test('snapshot estável remove credenciais e dados pessoais e valida resposta da IA', () => {
  const a = osSnapshot({ status: 'A', mensagem: 'IP 192.168.1.2 senha=abc email@exemplo.com' }, false);
  assert.doesNotMatch(a.message, /192\.168|abc|email@/);
  assert.equal(snapshotHash(a), snapshotHash({ ...a }));
  assert.notEqual(snapshotHash(a), snapshotHash({ ...a, closed: true }));
  assert.throws(() => parseOsAiSummary('{"resumo":"ok","relevante":true,"intervencao":"talvez"}'));
  const summary = parseOsAiSummary('{"resumo":"Cabo substituído.","relevante":true,"intervencao":"sim"}');
  assert.match(followupBody('42', 'POP A', true, summary), /finalizada.*POP A\nCabo substituído.\nIntervenção registrada/);
});

test('preserva medições novas no WhatsApp sem repetir a evidência comunicada', () => {
  const previous = 'AP A\nQueda detectada\nEvidência: UISP offline';
  const current = previous + '\nAP B\nNormalização detectada\nEvidência: Ethernet eth0: 1000 Mbps FULL → 10 Mbps HALF.';
  const evidence = changedEvidence(current, previous);
  assert.deepEqual(evidence, ['AP B · Evidência: Ethernet eth0: 1000 Mbps FULL → 10 Mbps HALF.']);
  const body = followupBody('42', 'POP A', false,
    { resumo: 'Velocidade Ethernet reduzida.', relevante: true, intervencao: 'nao_informada' }, evidence);
  assert.match(body, /1000 Mbps FULL → 10 Mbps HALF/);
});

test('acompanha mudanças, limita avisos e finaliza uma vez sem avisos sem novidade', async () => {
  const ticket: any = { id: 't', connection_id: 'u', ixc_id: 'x', ixc_os_id: '42', site_id: 's', closed_at: null };
  let state: any = null, calls = 0, relevant = true;
  const notices: any[] = [];
  const db: any = {
    ispRadioOsFollowup: {
      createMany: async ({ data }: any) => { if (!state) state = { ...data[0], revision: 0 }; },
      updateMany: async ({ where, data }: any) => {
        if (!state || where.ticket_id !== state.ticket_id ||
          (where.snapshot_hash?.not && where.snapshot_hash.not === state.snapshot_hash) ||
          (where.snapshot_hash && typeof where.snapshot_hash === 'string' && where.snapshot_hash !== state.snapshot_hash) ||
          (where.lease_token && where.lease_token !== state.lease_token) ||
          (where.closed_observed_at === null && state.closed_observed_at)) return { count: 0 };
        for (const [k, v] of Object.entries(data)) state[k] = (v as any)?.increment ? state[k] + (v as any).increment : v;
        return { count: 1 };
      },
      findMany: async () => state && !state.final_queued_at && +state.next_notice_at <= Date.now() ? [{ ...state }] : [],
    },
    ispRadioTicket: { findUnique: async () => ticket },
    ispStructureBinding: { findFirst: async () => ({ site_name: 'POP A' }) },
    ispWhatsappGroupRoute: { findFirst: async () => ({ id: 'r' }), findMany: async () => [{ id: 'r' }] },
    ispWhatsappGroupEvent: { createMany: async ({ data }: any) => notices.push(...data) },
    $transaction: async (fn: any) => fn(db),
  };
  const ai: any = { resolve: async () => ({ kind: 'OPENAI', connection: { provider_key: 'openai', config: {} } }) };
  const llm: any = { chat: async () => { calls++; return { content: JSON.stringify({
    resumo: 'Rede normalizada.', relevante: relevant, intervencao: 'nao_informada' }) }; } };
  const service = new IspRadioOsFollowupService(db, ai, llm);
  const due = () => { state.next_notice_at = new Date(0); };
  await service.observe(ticket, { status: 'A', mensagem: 'Queda' }, false);
  due(); await service.process('u');
  assert.equal(calls, 0); assert.equal(notices.length, 0);
  await service.observe(ticket, { status: 'A', mensagem: 'Normalização detectada' }, false);
  await service.process('u');
  assert.equal(notices.length, 0);
  due(); await service.process('u');
  assert.equal(notices.length, 1); assert.match(notices[0].body, /pendente.*atualização/);
  relevant = false;
  await service.observe(ticket, { status: 'A', mensagem: 'Normalização detectada  ' , mensagem_resposta: 'Formatação' }, false);
  due(); await service.process('u');
  assert.equal(notices.length, 1);
  relevant = true;
  await service.observe(ticket, { status: 'F', mensagem: 'Normalização detectada', solucao: 'Cabo trocado' }, true);
  await service.process('u'); await service.process('u');
  assert.equal(notices.length, 2); assert.match(notices[1].body, /finalizada/);
  assert.equal(notices[1].revision, 2);
});

test('falha de IA mantém a finalização pendente para nova tentativa', async () => {
  const item: any = { ticket_id: 't', snapshot: { status: 'F' }, snapshot_hash: 'h',
    closed_observed_at: new Date(), revision: 0 };
  const updates: any[] = [];
  const db: any = {
    ispRadioOsFollowup: { findMany: async () => [item],
      updateMany: async (args: any) => { updates.push(args); return { count: 1 }; } },
    ispRadioTicket: { findUnique: async () => ({ id: 't', ixc_os_id: '42' }) },
    ispWhatsappGroupRoute: { findFirst: async () => ({ id: 'r' }), findMany: async () => [{ id: 'r' }] },
  };
  const service = new IspRadioOsFollowupService(db, { resolve: async () => { throw new Error('offline'); } } as never, {} as never);
  await service.process('u');
  assert.match(updates[1].data.last_error, /IA/);
  assert.equal(updates[1].data.lease_token, null);
});
