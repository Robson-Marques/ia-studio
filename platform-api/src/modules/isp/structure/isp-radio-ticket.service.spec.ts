import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { IspRadioTicketService } from './isp-radio-ticket.service';

test('confirma vínculo omitido pela listagem apenas com filtros efetivos', async () => {
  const ticket: any = { id: 'local', ixc_id: 'x', ixc_ticket_id: '42', structure_id: '9' };
  let ignoresFilters = false;
  const ixc: any = { execute: async (_id: string, op: string, args: any) => {
    if (op === 'atendimento.estrutura_listar') return { data: [{ id: '42', status: 'T' }] };
    if (op === 'ixc.listar') {
      const match = args.grid_param[0].P === '9' && args.grid_param[1].P === 'E';
      return { data: ignoresFilters || match ? [{ id: '42' }] : [] };
    }
    throw new Error('Não deve editar atendimento sem confirmação.');
  } };
  const service = new IspRadioTicketService({} as never, ixc) as any;
  assert.equal((await service.remote(ticket)).id_estrutura, '9');
  ignoresFilters = true;
  await assert.rejects(() => service.remote(ticket), /Confira o vínculo/);
});

test('repara vínculo ausente somente em atendimento próprio identificado', async () => {
  const ticket: any = { id: 'local', ixc_id: 'x', ixc_ticket_id: '42', structure_id: '9' };
  const row: any = { id: '42', tipo: 'C', id_estrutura: '0', id_cliente: '0', status: 'T', su_status: 'EP',
    menssagem: '[IASTUDIO-RADIO-TICKET:local]' };
  const writes: any[] = [];
  const db: any = { ispRadioTicket: { update: async ({ data }: any) => Object.assign(ticket, data) } };
  const ixc: any = { execute: async (_id: string, op: string, args: any) => {
    if (op === 'atendimento.estrutura_listar') return { data: [row] };
    writes.push(args); Object.assign(row, args.dados); return {};
  } };
  const service = new IspRadioTicketService(db, ixc) as any;
  assert.equal((await service.remote(ticket)).id_estrutura, '9');
  assert.deepEqual(writes[0].dados, { tipo: 'E', id_estrutura: '9' });
  row.id_estrutura = '88'; row.tipo = 'E';
  await assert.rejects(() => service.remote(ticket), /esperada #9, retornada 88/);
  assert.equal(writes.length, 1);
  row.id_estrutura = '0'; row.id_cliente = '123'; ticket.structure_repair_attempt_at = null;
  await assert.rejects(() => service.remote(ticket), /Confira o vínculo/);
  assert.equal(writes.length, 1);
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
  for (const write of writes.filter((w) => w.op === 'ixc.editar'))
    assert.deepEqual(Object.keys(write.args.dados), ['mensagem']);
});
