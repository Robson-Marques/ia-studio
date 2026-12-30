import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IspRadioTicketService } from './isp-radio-ticket.service';

test('legacy tickets never receive partial updates', async () => {
  const ticket: any = { id: 'local', ixc_id: 'x', ixc_ticket_id: '42', structure_id: '9' };
  let calls = 0;
  const service = new IspRadioTicketService({} as never, { execute: async () => { calls++; } } as never) as any;
  await assert.rejects(() => service.deliver(ticket, { id: 'i' }, 'DOWN', null), /OS IXC ainda/);
  assert.equal(calls, 0);
});

test('incidente legado resolvido não cria OS nem altera atendimento', async () => {
  const updates: any[] = [];
  const db: any = {
    ispStructureSyncConfig: {
      findUnique: async () => ({ enabled: true, tickets_enabled: true, tickets_enabled_at: new Date(),
        os_enabled_at: new Date(), ticket_assunto_id: '2', os_setor_id: '3' }),
      updateMany: async () => ({ count: 1 }),
    },
    ispRadioIncident: { findMany: async () => [{ id: 'i', device_id: 'd', status: 'RESOLVED' }] },
    ispRadioTicketOccurrence: {
      findUnique: async () => ({ ticket: { id: 't', ixc_ticket_id: '42', ixc_os_id: null } }),
      update: async (args: any) => { updates.push(args); },
    },
  };
  const service = new IspRadioTicketService(db, { execute: async () => { throw new Error('IXC não deve ser chamado'); } } as never);
  await service.process('u');
  assert.deepEqual(updates[0].data, { up_skipped: true });
});

test('reutiliza chamado nas reincidências, respeita fechamento humano e não fecha no retorno', async () => {
  const config: any = { uisp_id: 'u', ixc_id: 'x', filial_id: '1', enabled: true, tickets_enabled: true,
    tickets_enabled_at: new Date(0), os_enabled_at: new Date(0), ticket_assunto_id: '2', os_setor_id: '3' };
  const incidents: any[] = [];
  const tickets: any[] = [];
  const occurrences: any[] = [];
  const remote: any[] = [];
  const writes: any[] = [];
  let loseNextResponse = false;
  const db: any = {
    ispStructureSyncConfig: {
      findUnique: async () => config,
      updateMany: async () => ({ count: 1 }),
    },
    ispStructureBinding: { findFirst: async () => ({ ixc_structure_id: '9' }) },
    ispRadioIncident: { findMany: async () => incidents.filter((i) => {
      const o = occurrences.find((x) => x.incident_id === i.id);
      return !o || !o.down_delivered_at || (i.resolved_at && !o.up_delivered_at && !o.up_skipped);
    }) },
    ispRadioTicket: {
      findUnique: async ({ where }: any) => tickets.find((t) => t.active_key === where.active_key) ?? null,
      create: async ({ data }: any) => { const t = { ...data, id: String(tickets.length + 1), ixc_ticket_id: null }; tickets.push(t); return t; },
      update: async ({ where, data }: any) => Object.assign(tickets.find((t) => t.id === where.id), data),
    },
    ispRadioTicketOccurrence: {
      findUnique: async ({ where }: any) => {
        const o = occurrences.find((x) => x.incident_id === where.incident_id);
        return o ? { ...o, ticket: tickets.find((t) => t.id === o.ticket_id) } : null;
      },
      findFirst: async ({ where }: any) => {
        const o = occurrences.filter((x) => x.ticket_id === where.ticket_id)
          .find((x) => incidents.find((i) => i.id === x.incident_id)?.resolved_at);
        return o ? { ...o, incident: incidents.find((i) => i.id === o.incident_id) } : null;
      },
      create: async ({ data }: any) => {
        const o = { ...data, down_delivered_at: null, up_delivered_at: null, up_skipped: false };
        occurrences.push(o); return { ...o, ticket: tickets.find((t) => t.id === o.ticket_id) };
      },
      update: async ({ where, data }: any) => Object.assign(occurrences.find((o) => o.incident_id === where.incident_id), data),
    },
  };
  const ixc: any = { execute: async (_id: string, op: string, args: any) => {
    if (op === 'ixc.listar') {
      if (args.tabela === 'su_oss_chamado') return { data: remote.filter((r) => String(r[args.qtype.split('.')[1]]) === args.query) };
      return { data: [{ id: args.query, id_processo: '0' }] };
    }
    if (op === 'atendimento.estrutura_listar') return { data: args.id
      ? remote.filter((r) => r.id === args.id) : remote.filter((r) => r.id_estrutura === args.id_estrutura) };
    writes.push({ op, args });
    if (op === 'ixc.inserir') {
      assert.equal(args.tabela, 'su_oss_chamado');
      const r = { ...args.dados, id: String(remote.length + 100) };
      remote.push(r);
      if (loseNextResponse) { loseNextResponse = false; throw new Error('Timeout após inserção'); }
      return { id: r.id };
    }
    if (op === 'ixc.editar') { assert.equal(args.tabela, 'su_oss_chamado'); Object.assign(remote.find((r) => r.id === args.id), args.dados); return {}; }
    throw new Error('Operação inesperada');
  } };
  const service = new IspRadioTicketService(db, ixc);
  const add = (id: string, start: number) => {
    const i = { id, device_id: 'r', device_name: 'AP', site_id: 's', site_name: 'POP',
      opened_at: new Date(start), resolved_at: null };
    incidents.push(i); return i;
  };
  const first = add('i1', 1000);
  await service.process('u');
  assert.equal(remote.length, 1);
  assert.equal(remote[0].tipo, 'E');
  assert.equal(remote[0].id_estrutura, '9');
  assert.equal(remote[0].setor, '3');
  assert.equal(remote[0].id_assunto, '2');
  assert.equal(remote[0].prioridade, 'N');
  assert.match(remote[0].mensagem, /Offline detectado/);
  assert.equal(remote[0].status, 'A');
  assert.equal(remote[0].id_ticket, undefined);
  (first as any).resolved_at = new Date(61000);
  await service.process('u');
  assert.match(remote[0].mensagem, /Normalização detectada/);
  assert.equal(remote[0].status, 'A');
  const second = add('i2', 121000);
  await service.process('u');
  assert.equal(remote.length, 1);
  assert.match(remote[0].mensagem, /Reincidência/);
  assert.match(remote[0].mensagem, /0h 1min 0s/);
  await service.process('u');
  assert.equal(writes.length, 3);
  (second as any).resolved_at = new Date(151000);
  await service.process('u');
  remote[0].status = 'F'; // Encerramento manual no IXC.
  const third = add('i3', 181000);
  await service.process('u');
  assert.equal(remote.length, 2);
  assert.ok(tickets[0].closed_at);
  (third as any).resolved_at = new Date(201000);
  await service.process('u');
  remote[1].status = 'F';
  add('i4', 241000);
  loseNextResponse = true;
  await service.process('u');
  assert.equal(remote.length, 3);
  await service.process('u');
  assert.equal(remote.length, 3); // Recupera o POST aceito pelo marcador.
  for (const write of writes.filter((w) => w.op === 'ixc.editar')) {
    assert.equal(write.args.dados.tipo, 'E');
    assert.equal(write.args.dados.id_estrutura, '9');
    assert.equal(write.args.dados.id_assunto, '2');
    assert.equal(write.args.dados.setor, '3');
    assert.equal(write.args.dados.prioridade, 'N');
    assert.equal(write.args.dados.status, 'A');
    assert.equal(write.args.dados.origem_endereco, 'M');
    assert.equal(write.args.dados.origem_endereco_estrutura, 'E');
    assert.ok(write.args.dados.mensagem);
  }
});
