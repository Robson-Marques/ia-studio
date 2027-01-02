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

test('remove apenas o vínculo local de OS ausente em consulta IXC válida', async () => {
  const ticket: any = { id: 'local', ixc_id: 'x', ixc_os_id: '39150', structure_id: '15' };
  const updates: any[] = [];
  const tx: any = {
    ispRadioTicket: { updateMany: async (args: any) => { updates.push(args); return { count: 1 }; } },
    ispRadioTicketOccurrence: { updateMany: async (args: any) => { updates.push(args); } },
    ispRadioIncident: { updateMany: async (args: any) => { updates.push(args); } },
  };
  const db: any = { $transaction: async (fn: any) => fn(tx) };
  const service = new IspRadioTicketService(db, { execute: async () => ({ data: [] }) } as never) as any;
  await assert.rejects(() => service.remoteOs(ticket), /39150 não encontrada/);
  await service.forgetMissingOs(ticket);
  assert.deepEqual(updates[0].where, { id: 'local', ixc_os_id: '39150' });
  assert.equal(updates[0].data.ixc_os_id, null);
  assert.equal(updates[0].data.active_key, null);
  assert.deepEqual(updates[1], { where: { ticket_id: 'local' }, data: { up_skipped: true } });
  await assert.rejects(() => service.remoteOs({ ...ticket, os_create_attempt_at: new Date() }), /recém-criada/);
  const failed = new IspRadioTicketService(db, { execute: async () => { throw new Error('Timeout'); } } as never) as any;
  await assert.rejects(() => failed.remoteOs(ticket), /Timeout/);
  assert.equal(updates[2].where.last_observed_state, 'missing');
  assert.equal(updates.length, 3);
});

test('remove somente marcadores conhecidos da OS e preserva a mensagem e o status', async () => {
  const row: any = { id: '42', tipo: 'E', id_estrutura: '9', id_assunto: '2', setor: '3',
    prioridade: 'N', status: 'A', mensagem: '[IASTUDIO-RADIO-OS:local]\n[IASTUDIO-RADIO-EVENT:i1:DOWN]\nAP Centro\nNota da equipe' };
  let cleaned = false;
  const db: any = { ispRadioTicket: { update: async () => { cleaned = true; } } };
  const ixc: any = { execute: async (_id: string, op: string, args: any) => {
    if (op === 'ixc.listar') return { data: [row] };
    assert.equal(args.dados.status, 'A');
    assert.equal(args.dados.origem_endereco, 'M');
    Object.assign(row, args.dados);
    return {};
  } };
  const service = new IspRadioTicketService(db, ixc) as any;
  await service.cleanLegacyMarkers({ id: 'local', ixc_id: 'x', ixc_os_id: '42', structure_id: '9' }, ['i1']);
  assert.equal(row.mensagem, 'AP Centro\nNota da equipe');
  assert.equal(cleaned, true);
});

test('incidente legado resolvido não cria OS nem altera atendimento', async () => {
  const updates: any[] = [];
  const db: any = {
    ispRadioAlertEpisode: { findMany: async () => [] },
    ispRadioHealthEvent: { findMany: async () => [], findFirst: async () => null },
    ispStructureSyncConfig: {
      findUnique: async () => ({ enabled: true, tickets_enabled: true, tickets_enabled_at: new Date(),
        os_enabled_at: new Date(), ticket_assunto_id: '2', os_setor_id: '3' }),
      updateMany: async () => ({ count: 1 }),
    },
    ispRadioIncident: { findMany: async () => [{ id: 'i', device_id: 'd', status: 'RESOLVED' }] },
    ispRadioTicket: { findMany: async () => [] },
    ispRadioTicketOccurrence: {
      findMany: async () => [],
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
  const health: any[] = [];
  const remote: any[] = [];
  const writes: any[] = [];
  let loseNextResponse = false;
  const db: any = {
    ispRadioAlertEpisode: { findMany: async () => [] },
    ispRadioHealthEvent: {
      findMany: async () => health.filter((e) => !e.ixc_delivered_at),
      findFirst: async ({ where }: any) => health.find((e) => e.ticket_id === where.ticket_id) ?? null,
      update: async ({ where, data }: any) => Object.assign(health.find((e) => e.id === where.id), data),
    },
    ispStructureSyncConfig: {
      findUnique: async () => config,
      updateMany: async () => ({ count: 1 }),
    },
    ispStructureBinding: { findFirst: async () => ({ ixc_structure_id: '9' }) },
    ispWhatsappGroupRoute: { findMany: async () => [] },
    ispRadioIncident: { findMany: async () => incidents.filter((i) => {
      const o = occurrences.find((x) => x.incident_id === i.id);
      return !o || !o.down_delivered_at || i.status === 'OPEN' || (i.resolved_at && !o.up_delivered_at && !o.up_skipped);
    }) },
    ispRadioTicket: {
      findMany: async ({ where }: any) => where.ixc_os_id
        ? tickets.filter((t) => t.ixc_os_id && !t.os_markers_cleaned_at).map((t) => ({ ...t,
          occurrences: occurrences.filter((o) => o.ticket_id === t.id) }))
        : tickets.filter((t) => t.connection_id === where.connection_id && t.ixc_id === where.ixc_id &&
          t.structure_id === where.structure_id && (t.active_key || t.ixc_os_id)),
      findUnique: async ({ where }: any) => tickets.find((t) => t.active_key === where.active_key) ?? null,
      create: async ({ data }: any) => { const t = { ...data, id: String(tickets.length + 1), ixc_ticket_id: null }; tickets.push(t); return t; },
      update: async ({ where, data }: any) => Object.assign(tickets.find((t) => t.id === where.id), data),
      updateMany: async ({ where, data }: any) => {
        const t = tickets.find(x => x.id === where.id && !x.notification_initialized_at);
        if (t) Object.assign(t, data);
        return { count: t ? 1 : 0 };
      },
    },
    ispRadioTicketOccurrence: {
      findMany: async () => [],
      findUnique: async ({ where }: any) => {
        const o = occurrences.find((x) => x.incident_id === where.incident_id);
        return o ? { ...o, ticket: tickets.find((t) => t.id === o.ticket_id) } : null;
      },
      findFirst: async ({ where }: any) => {
        const o = occurrences.filter((x) => x.ticket_id === where.ticket_id)
          .find((x) => {
            const i = incidents.find((row) => row.id === x.incident_id);
            return !where.incident || (i?.resolved_at && (!where.incident.device_id || i.device_id === where.incident.device_id));
          });
        return o ? { ...o, incident: incidents.find((i) => i.id === o.incident_id) } : null;
      },
      create: async ({ data }: any) => {
        const o = { ...data, down_delivered_at: null, up_delivered_at: null, up_skipped: false };
        occurrences.push(o); return { ...o, ticket: tickets.find((t) => t.id === o.ticket_id) };
      },
      update: async ({ where, data, include }: any) => {
        const o = Object.assign(occurrences.find((o) => o.incident_id === where.incident_id), data);
        return include?.ticket ? { ...o, ticket: tickets.find((t) => t.id === o.ticket_id) } : o;
      },
      count: async ({ where }: any) => occurrences.filter((o) => o.ticket_id === where.ticket_id).length,
    },
  };
  db.$transaction = async (fn: any) => fn(db);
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
  assert.match(remote[0].mensagem, /Queda detectada/);
  assert.equal(remote[0].status, 'A');
  assert.equal(remote[0].id_ticket, undefined);
  (first as any).resolved_at = new Date(61000);
  await service.process('u');
  assert.match(remote[0].mensagem, /Normalização detectada/);
  assert.equal(remote[0].status, 'A');
  const second = add('i2', 121000);
  await service.process('u');
  assert.equal(remote.length, 1);
  assert.equal(remote[0].mensagem.split('Queda detectada').length - 1, 2);
  assert.match(remote[0].mensagem, /Duração observada: 0h 1min 0s/);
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
  tickets[tickets.length - 1].active_key = null; // Vínculo legado sem chave ativa.
  const other = { id: 'i5', device_id: 'r2', device_name: 'Outro rádio', site_id: 's', site_name: 'POP',
    opened_at: new Date(300000), resolved_at: null as Date | null, status: 'OPEN' };
  incidents.push(other);
  await service.process('u');
  assert.equal(remote.length, 3);
  assert.match(remote[2].mensagem, /Outro rádio/);
  other.resolved_at = new Date(360000);
  other.status = 'RESOLVED';
  await service.process('u');
  assert.equal(remote.length, 3);
  assert.match(remote[2].mensagem, /Normalização detectada/);
  assert.match(remote[2].mensagem, /Outro rádio\nQueda detectada em [^\n]+ \| Normalização detectada em [^\n]+ \| Duração observada:/);
  assert.doesNotMatch(remote[2].mensagem, /IASTUDIO-RADIO/);
  // Uma OS antiga por dispositivo já vinculada é reconciliada com a OS da estrutura.
  const legacy = { id: 'i6', device_id: 'r3', device_name: 'CLI IGREJA ROQUE', site_id: 's', site_name: 'POP',
    opened_at: new Date(400000), resolved_at: null, status: 'OPEN' };
  incidents.push(legacy);
  const legacyTicket = { id: 'legacy', connection_id: 'u', ixc_id: 'x', structure_id: '9',
    active_key: 'u:device:r3', ixc_os_id: '999', os_markers_cleaned_at: new Date() };
  tickets.push(legacyTicket);
  remote.push({ id: '999', tipo: 'E', id_estrutura: '9', status: 'A',
    id_assunto: '2', setor: '3', prioridade: 'N', mensagem: 'OS antiga' });
  occurrences.push({ incident_id: 'i6', ticket_id: 'legacy', down_delivered_at: new Date(), up_delivered_at: null });
  await service.process('u');
  assert.equal(remote.length, 4);
  assert.equal(occurrences.find((o) => o.incident_id === 'i6').ticket_id, tickets[2].id);
  assert.match(remote[2].mensagem, /CLI IGREJA ROQUE\nQueda detectada/);
  assert.equal(remote[3].mensagem, 'OS antiga'); // Não exclui nem encerra a OS antiga.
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
  health.push({ id: 'h1', device_id: 'r3', device_name: 'CLI IGREJA ROQUE', site_id: 's',
    observed_at: new Date(500000), message: 'CLI IGREJA ROQUE\nEthernet eth0: 1000 Mbps FULL → 100 Mbps FULL.' });
  await service.process('u');
  assert.equal(remote.length, 4);
  assert.ok(health[0].ixc_delivered_at);
  assert.match(remote[2].mensagem, /1000 Mbps FULL → 100 Mbps FULL/);
  await service.process('u');
  assert.equal(remote[2].mensagem.split('1000 Mbps FULL → 100 Mbps FULL').length - 1, 1);
});

test('resumo de episódio atualiza o mesmo texto da OS e preserva notas humanas', async () => {
  const events: any[] = [
    { id: 'e1', episode_id: 'ep', ticket_id: null, site_id: 's', device_id: 'd', device_name: 'AP A',
      observed_at: new Date(1000), message: 'AP A\nOcorrências: 1', previous_message: null },
    { id: 'e2', episode_id: 'ep', ticket_id: null, site_id: 's', device_id: 'd', device_name: 'AP A',
      observed_at: new Date(2000), message: 'AP A\nOcorrências: 3', previous_message: 'AP A\nOcorrências: 1' },
  ];
  const episode: any = { id: 'ep', ticket_id: null, condition_active: true, kind: 'COMMUNICATION', accounted_cycles: 0 };
  const ticket: any = { id: 't', ixc_id: 'x', ixc_os_id: '42', structure_id: '9',
    completed_cycles: 0, notified_cycles: 0, notify_on_open: false };
  const row: any = { id: '42', tipo: 'E', id_estrutura: '9', id_assunto: '2', setor: '3',
    prioridade: 'N', status: 'A', mensagem: 'Nota da equipe' };
  const db: any = {
    ispRadioHealthEvent: {
      findMany: async () => events.filter(e => !e.ixc_delivered_at),
      findFirst: async () => null,
      update: async ({ where, data }: any) => Object.assign(events.find(e => e.id === where.id), data),
    },
    ispRadioAlertEpisode: { findUnique: async () => episode,
      update: async ({ data }: any) => Object.assign(episode, data) },
    ispStructureBinding: { findFirst: async () => ({ ixc_structure_id: '9' }) },
    ispRadioTicket: { findUnique: async () => ticket, update: async ({ data }: any) => Object.assign(ticket, data) },
    ispStructureSyncConfig: { updateMany: async () => ({ count: 1 }) },
  };
  db.$queryRaw = async () => [];
  db.$transaction = async (fn: any) => fn(db);
  let writes = 0;
  const service = new IspRadioTicketService(db, { execute: async (_: string, op: string, args: any) => {
    if (op === 'ixc.listar') return { data: [row] };
    if (op === 'ixc.editar') { writes++; Object.assign(row, args.dados); return {}; }
    throw new Error('Operação inesperada');
  } } as never) as any;
  service.structureTicket = async () => ticket;
  service.ensureRemote = async () => ticket;
  const errors: string[] = [];
  await service.processHealth('u', { ixc_id: 'x', filial_id: '1', ticket_assunto_id: '2',
    os_setor_id: '3', os_enabled_at: new Date(0) }, 'token', errors);
  assert.deepEqual(errors, []);
  assert.equal(writes, 2);
  assert.equal(row.mensagem, 'Nota da equipe\n\nAP A\nOcorrências: 3');
  assert.equal(episode.ticket_id, 't');
});

test('notifica a abertura e cada dez retornos confirmados uma única vez', async () => {
  const ticket: any = { id: 't', ixc_os_id: '42', notify_on_open: true, notification_initialized_at: null,
    completed_cycles: 0, notified_cycles: 0, communication_cycles: 0, latency_cycles: 0,
    notified_communication_cycles: 0, notified_latency_cycles: 0, closed_at: null };
  const episode: any = { id: 'ep', kind: 'COMMUNICATION', accounted_cycles: 0 };
  const notices: any[] = [], events: any[] = [];
  const db: any = {
    ispRadioTicket: { findUnique: async () => ticket, update: async ({ data }: any) => Object.assign(ticket, data) },
    ispRadioAlertEpisode: { findUnique: async () => episode, update: async ({ data }: any) => {
      episode.accounted_cycles += data.accounted_cycles.increment; return episode;
    } },
    ispWhatsappGroupRoute: { findMany: async () => [{ id: 'r' }] },
    ispWhatsappGroupEvent: { createMany: async ({ data }: any) => notices.push(...data) },
    ispRadioHealthEvent: { update: async (args: any) => events.push(args) },
    $queryRaw: async (sql: TemplateStringsArray) => {
      assert.match(sql.join('?'), /pg_advisory_xact_lock\(.*\)::text AS acquired/);
      return [];
    },
    $transaction: async (fn: any) => fn(db),
  };
  const service = new IspRadioTicketService(db, {} as never) as any;
  const event = { id: 'e', episode_id: 'ep', connection_id: 'u', site_name: 'POP A', device_name: 'AP A',
    message: 'AP A', cycle_count: 0 };
  await service.finishHealth(event, ticket);
  assert.equal(notices.length, 1);
  for (let n = 1; n <= 9; n++) await service.finishHealth({ ...event, cycle_count: n }, ticket);
  assert.equal(notices.length, 1);
  await service.finishHealth({ ...event, cycle_count: 10 }, ticket);
  await service.finishHealth({ ...event, cycle_count: 10 }, ticket);
  assert.equal(ticket.completed_cycles, 10);
  assert.equal(notices.length, 2);
  assert.match(notices[1].body, /10 ciclos recentes/);
  assert.equal(notices[1].revision, 2);
  episode.kind = 'LATENCY'; episode.accounted_cycles = 0;
  await service.finishHealth({ ...event, cycle_count: 9 }, ticket);
  assert.equal(notices.length, 2);
  await service.finishHealth({ ...event, cycle_count: 10 }, ticket);
  assert.equal(notices.length, 3);
  assert.equal(notices[2].revision, 3);
  assert.match(notices[2].body, /Latência elevada/);
});

test('bloqueio de encerramento retorna tipo suportado pelo Prisma', async () => {
  let locked = false;
  const tx: any = {
    $queryRaw: async (sql: TemplateStringsArray) => {
      assert.match(sql.join('?'), /pg_advisory_xact_lock\(.*\)::text AS acquired/);
      locked = true;
    },
    ispRadioAlertEpisode: { findMany: async () => [], updateMany: async () => ({ count: 0 }) },
    ispRadioTicket: { updateMany: async () => ({ count: 0 }) },
    ispRadioAlertWatch: { updateMany: async () => ({ count: 0 }) },
  };
  const service = new IspRadioTicketService({ $transaction: async (fn: any) => fn(tx) } as never, {} as never) as any;
  await service.retireTicketEpisodes('u', 't');
  assert.equal(locked, true);
});
