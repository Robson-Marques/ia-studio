import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { IspRadioIncident, IspRadioTicket } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { eventMarker, radioEventText, ticketState, TicketRow } from './isp-radio-ticket.logic';

const numeric = (value: unknown, label: string) => {
  const id = String(value ?? '').trim();
  if (!/^[1-9]\d*$/.test(id)) throw new BadRequestException(label + ' inválido.');
  return id;
};
const ticketMarker = (id: string) => '[IASTUDIO-RADIO-TICKET:' + id + ']';

@Injectable()
export class IspRadioTicketService {
  constructor(private readonly db: PrismaService, private readonly ixc: ConnectionsService) {}

  async config(uispId: string) {
    const c = await this.db.ispStructureSyncConfig.findUnique({ where: { uisp_id: uispId } });
    const pending = await this.db.ispRadioTicket.findMany({ where: { connection_id: uispId,
      ixc_ticket_id: null, create_attempt_at: { not: null } },
      select: { id: true, device_id: true, create_attempt_at: true } });
    return { config: c ? { enabled: c.tickets_enabled, assunto_id: c.ticket_assunto_id,
      setor_id: c.ticket_setor_id, last_run_at: c.ticket_last_run_at, last_error: c.ticket_last_error, pending } : null };
  }

  async retryCreation(uispId: string, ticketId: string, confirmed: unknown) {
    if (confirmed !== true) throw new BadRequestException('Confirme a verificação no IXC.');
    const ticket = await this.db.ispRadioTicket.findFirst({ where: { id: ticketId, connection_id: uispId } });
    if (!ticket || ticket.ixc_ticket_id || !ticket.create_attempt_at ||
      Date.now() - ticket.create_attempt_at.getTime() < 300000)
      throw new ConflictException('A tentativa ainda está em andamento ou já foi confirmada.');
    const found = await this.recover(ticket);
    if (found) {
      await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { ixc_ticket_id: numeric(found.id, 'ID do atendimento') } });
    } else {
      await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { create_attempt_at: null } });
    }
    return this.config(uispId);
  }

  async save(uispId: string, input: TicketRow) {
    const c = await this.db.ispStructureSyncConfig.findUnique({ where: { uisp_id: uispId } });
    if (!c) throw new BadRequestException('Configure primeiro a sincronização de estruturas.');
    if (typeof input.enabled !== 'boolean') throw new BadRequestException('Informe enabled.');
    if (input.enabled && !c.enabled) throw new BadRequestException('Ative primeiro a sincronização de estruturas.');
    const assunto = input.enabled ? numeric(input.assunto_id, 'Assunto') : c.ticket_assunto_id;
    const setor = input.enabled ? numeric(input.setor_id, 'Setor') : c.ticket_setor_id;
    if (input.enabled) {
      // Confirma os cadastros na conexão selecionada antes de habilitar gravações.
      await this.lookup(c.ixc_id, 'su_oss_assunto', assunto!);
      await this.lookup(c.ixc_id, 'su_ticket_setor', setor!);
    }
    await this.db.ispStructureSyncConfig.update({ where: { uisp_id: uispId }, data: {
      tickets_enabled: input.enabled, ticket_assunto_id: assunto, ticket_setor_id: setor,
      ...(!c.tickets_enabled && input.enabled ? { tickets_enabled_at: new Date() } : {}),
      ...(!input.enabled ? { ticket_last_error: null } : {}),
    } });
    return this.config(uispId);
  }

  private async list(ixcId: string, table: string, field: string, value: string, page = 1): Promise<TicketRow[]> {
    const r = await this.ixc.execute(ixcId, 'ixc.listar', { tabela: table, qtype: table + '.' + field,
      query: value, oper: '=', page: String(page), rp: '200', sortname: table + '.id', sortorder: 'asc' }) as { data?: TicketRow[] };
    if (!Array.isArray(r?.data)) throw new Error('Listagem IXC inválida.');
    return r.data;
  }

  private async lookup(ixcId: string, table: string, id: string) {
    const rows = await this.list(ixcId, table, 'id', id);
    const row = rows.find((r) => String(r.id) === id);
    if (!row) throw new Error('Cadastro não encontrado no IXC: ' + table + ' #' + id);
    return row;
  }

  private async remote(ticket: IspRadioTicket) {
    if (!ticket.ixc_ticket_id) throw new Error('Atendimento IXC ainda não confirmado.');
    const read = async () => {
      const result = await this.ixc.execute(ticket.ixc_id, 'atendimento.estrutura_listar', { id: ticket.ixc_ticket_id }) as { data: TicketRow[] };
      const row = result.data?.find((r) => String(r.id) === ticket.ixc_ticket_id);
      if (!row) throw new Error('Atendimento IXC #' + ticket.ixc_ticket_id + ' não encontrado.');
      return row;
    };
    const valid = (row: TicketRow) => String(row.id_estrutura ?? '').trim() === ticket.structure_id &&
      String(row.tipo ?? '').trim().toUpperCase() === 'E';
    let row = await read();
    if (valid(row)) return row;
    // Algumas versões do IXC omitem tipo e id_estrutura na projeção da listagem.
    // Confirma os dois campos por filtros, incluindo controles negativos para
    // detectar servidores que ignoram os filtros.
    const absent = (v: unknown) => v === undefined || v === null || String(v).trim() === '';
    if ((absent(row.id_estrutura) || String(row.id_estrutura) === ticket.structure_id) &&
        (absent(row.tipo) || String(row.tipo).toUpperCase() === 'E') &&
        (absent(row.id_estrutura) || absent(row.tipo))) {
      const matches = async (structure: string, type: string) => {
        const result = await this.ixc.execute(ticket.ixc_id, 'ixc.listar', {
          tabela: 'su_ticket', qtype: 'su_ticket.id', query: ticket.ixc_ticket_id, oper: '=',
          rp: '200', page: '1', grid_param: [
            { TB: 'su_ticket.id_estrutura', OP: '=', P: structure },
            { TB: 'su_ticket.tipo', OP: '=', P: type },
          ],
        }) as { data?: TicketRow[] };
        if (!Array.isArray(result?.data)) throw new Error('IXC não confirmou a consulta de vínculo.');
        return result.data.some((r) => String(r.id) === ticket.ixc_ticket_id);
      };
      if (await matches(ticket.structure_id, 'E') &&
          !await matches('0', 'E') && !await matches(ticket.structure_id, 'C'))
        return { ...row, tipo: 'E', id_estrutura: ticket.structure_id };
    }
    // Só tenta corrigir um atendimento criado por nós, sem cliente ou outra estrutura vinculada.
    const structure = String(row.id_estrutura ?? '').trim();
    const customer = String(row.id_cliente ?? '').trim();
    const type = String(row.tipo ?? '').trim().toUpperCase();
    const owned = String(row.menssagem ?? '').includes(ticketMarker(ticket.id));
    const safe = owned && ['', '0'].includes(customer) && ['', '0', ticket.structure_id].includes(structure) &&
      ['', 'C', 'E'].includes(type) && ticketState(row) === 'open';
    const lastAttempt = ticket.structure_repair_attempt_at?.getTime() ?? 0;
    if (safe && Date.now() - lastAttempt > 900000) {
      await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { structure_repair_attempt_at: new Date() } });
      await this.ixc.execute(ticket.ixc_id, 'ixc.editar', { tabela: 'su_ticket', id: ticket.ixc_ticket_id,
        dados: { tipo: 'E', id_estrutura: ticket.structure_id } });
      row = await read();
      if (valid(row)) return row;
    }
    const display = (v: unknown) => /^[a-z0-9_-]{1,20}$/i.test(String(v ?? '').trim()) ? String(v).trim() : 'ausente';
    throw new Error('IXC atendimento #' + ticket.ixc_ticket_id + ': estrutura esperada #' + ticket.structure_id +
      ', retornada ' + display(row.id_estrutura) + ', tipo ' + display(row.tipo) +
      '. Confira o vínculo no IXC; nenhum novo chamado será aberto para este vínculo.');
  }

  private async recover(ticket: IspRadioTicket) {
    const matches: TicketRow[] = [];
    for (let page = 1; page <= 100; page++) {
      const result = await this.ixc.execute(ticket.ixc_id, 'atendimento.estrutura_listar',
        { id_estrutura: ticket.structure_id, page: String(page) }) as { data: TicketRow[] };
      const rows = result.data;
      if (!Array.isArray(rows)) throw new Error('Listagem de atendimentos IXC inválida.');
      matches.push(...rows.filter((r) => String(r.menssagem ?? '').includes(ticketMarker(ticket.id))));
      if (rows.length < 200) {
        if (matches.length > 1) throw new Error('Marcador de atendimento duplicado no IXC.');
        return matches[0];
      }
    }
    throw new Error('Não foi possível concluir a busca de atendimento no IXC.');
  }

  private async ensureRemote(ticket: IspRadioTicket, incident: IspRadioIncident, assunto: string, setor: string, filial: string, previous: Date | null) {
    if (ticket.ixc_ticket_id) return ticket;
    let found = await this.recover(ticket);
    if (!found) {
      if (ticket.create_attempt_at)
        throw new Error('Criação sem confirmação. Confira o atendimento no IXC antes de autorizar nova tentativa nas configurações.');
      const subject = await this.lookup(ticket.ixc_id, 'su_oss_assunto', assunto);
      const process = String(subject.id_processo ?? '');
      const text = ticketMarker(ticket.id) + '\n' + radioEventText(incident, 'DOWN', previous);
      ticket = await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { create_attempt_at: new Date() } });
      const response = await this.ixc.execute(ticket.ixc_id, 'ixc.inserir', { tabela: 'su_ticket', dados: {
        tipo: 'E', id_estrutura: ticket.structure_id, id_filial: filial,
        id_assunto: assunto, id_ticket_setor: setor, titulo: (incident.kind === 'POP'
          ? 'POP inteiro offline — ' + (incident.site_name ?? incident.device_name)
          : 'AP offline — ' + incident.device_name + ' | ' + (incident.site_name ?? 'Sem POP')).slice(0, 200),
        ...(/^[1-9]\d*$/.test(process) ? { id_wfl_processo: process } : {}),
        menssagem: text, su_status: 'N', status: 'T', prioridade: 'N', id_ticket_origem: 'I',
        interacao_pendente: 'N', origem_cadastro: 'P',
      } }) as TicketRow;
      const id = numeric(response?.id ?? response?.id_gerado, 'ID retornado pelo IXC');
      // Persiste o ID antes de qualquer outra chamada remota.
      ticket = await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { ixc_ticket_id: id } });
      await this.remote(ticket);
      return ticket;
    }
    const id = numeric(found.id, 'ID do atendimento');
    ticket = await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { ixc_ticket_id: id } });
    await this.remote(ticket);
    return ticket;
  }

  private async deliver(ticket: IspRadioTicket, incident: IspRadioIncident, kind: 'DOWN' | 'UP', previous: Date | null) {
    const row = await this.remote(ticket);
    if (typeof row.menssagem !== 'string')
      throw new Error('IXC não retornou a mensagem do atendimento. Anotação preservada; confira a permissão de leitura.');
    const original = String(row.menssagem ?? '');
    if (original.includes(eventMarker(incident.id, kind))) return true;
    const state = ticketState(row);
    if (state === 'closed') return false;
    if (state !== 'open') throw new Error('Estado do atendimento IXC não reconhecido. Verifique o status no IXC.');
    const message = original + (original ? '\n\n' : '') + radioEventText(incident, kind, previous);
    // Preserva a mensagem existente. Não envia campos de status ou encerramento.
    await this.ixc.execute(ticket.ixc_id, 'ixc.editar', { tabela: 'su_ticket', id: ticket.ixc_ticket_id,
      dados: { menssagem: message } });
    const confirmed = await this.remote(ticket);
    if (!String(confirmed.menssagem ?? '').includes(eventMarker(incident.id, kind)))
      throw new Error('O IXC não confirmou a anotação do atendimento.');
    return true;
  }

  private async renew(uispId: string, token: string) {
    const r = await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, tickets_enabled: true,
      ticket_lease_token: token, ticket_lease_until: { gt: new Date() } },
      data: { ticket_lease_until: new Date(Date.now() + 180000) } });
    if (!r.count) throw new ConflictException('Automação desativada ou execução sem exclusividade.');
  }

  async process(uispId: string) {
    const config = await this.db.ispStructureSyncConfig.findUnique({ where: { uisp_id: uispId } });
    if (!config?.enabled || !config.tickets_enabled || !config.tickets_enabled_at ||
      !config.ticket_assunto_id || !config.ticket_setor_id) return;
    const token = randomUUID();
    const acquired = await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId,
      tickets_enabled: true, OR: [{ ticket_lease_until: null }, { ticket_lease_until: { lt: new Date() } }] },
      data: { ticket_lease_token: token, ticket_lease_until: new Date(Date.now() + 180000) } });
    if (!acquired.count) return;
    const errors: string[] = [];
    try {
      const incidents = await this.db.ispRadioIncident.findMany({ where: { connection_id: uispId,
        OR: [{ opened_at: { gte: config.tickets_enabled_at } }, { resolved_at: null },
          { resolved_at: { gte: config.tickets_enabled_at } }],
        AND: [{ OR: [{ kind: { in: ['AP', 'POP'] }, ticket_suppressed: false },
          { ticket_occurrence: { isNot: null } }] }, { OR: [{ ticket_occurrence: null }, { status: 'RESOLVED',
          ticket_occurrence: { up_delivered_at: null, up_skipped: false } },
          { ticket_occurrence: { down_delivered_at: null } }] }] },
        orderBy: [{ opened_at: 'asc' }, { id: 'asc' }] });
      const blocked = new Set<string>();
      for (const incident of incidents) {
        await this.renew(uispId, token);
        if (blocked.has(incident.device_id)) continue;
        try {
          let occurrence = await this.db.ispRadioTicketOccurrence.findUnique({ where: { incident_id: incident.id },
            include: { ticket: true } });
          if (!occurrence) {
            if (!incident.site_id) throw new Error('Rádio sem site associado.');
            const binding = await this.db.ispStructureBinding.findFirst({ where: { uisp_id: uispId,
              ixc_id: config.ixc_id, site_id: incident.site_id, state: 'ACTIVE', active_key: { not: null } } });
            if (!binding?.ixc_structure_id) throw new Error('Site ainda sem estrutura ativa vinculada no IXC.');
            const key = uispId + ':' + incident.device_id;
            let ticket = await this.db.ispRadioTicket.findUnique({ where: { active_key: key } });
            if (ticket?.ixc_ticket_id) {
              const state = ticketState(await this.remote(ticket));
              if (state === 'unknown') throw new Error('Estado do atendimento IXC não reconhecido.');
              if (state === 'closed') {
                await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { active_key: null, closed_at: new Date() } });
                ticket = null;
              } else if (ticket.structure_id !== binding.ixc_structure_id || ticket.ixc_id !== config.ixc_id) {
                throw new Error('O rádio mudou de estrutura com atendimento ainda aberto. Revise o vínculo no IXC.');
              }
            }
            if (!ticket) ticket = await this.db.ispRadioTicket.create({ data: { connection_id: uispId,
              device_id: incident.device_id, site_id: incident.site_id, ixc_id: config.ixc_id,
              structure_id: binding.ixc_structure_id, active_key: key } });
            const prev = await this.db.ispRadioTicketOccurrence.findFirst({ where: { ticket_id: ticket.id,
              incident: { resolved_at: { not: null } } }, orderBy: { incident: { opened_at: 'desc' } },
              include: { incident: true } });
            occurrence = await this.db.ispRadioTicketOccurrence.create({ data: { incident_id: incident.id,
              ticket_id: ticket.id, previous_up_at: prev?.incident.resolved_at }, include: { ticket: true } });
          }
          let ticket = occurrence.ticket;
          if (!occurrence.down_delivered_at) {
            ticket = await this.ensureRemote(ticket, incident, config.ticket_assunto_id, config.ticket_setor_id, config.filial_id, occurrence.previous_up_at);
            if (!await this.deliver(ticket, incident, 'DOWN', occurrence.previous_up_at)) {
              // A equipe pode encerrar o atendimento entre a associação e a anotação.
              const old = ticket;
              const next = await this.db.$transaction(async (tx) => {
                await tx.ispRadioTicket.update({ where: { id: old.id }, data: { active_key: null, closed_at: new Date() } });
                const fresh = await tx.ispRadioTicket.create({ data: { connection_id: uispId,
                  device_id: incident.device_id, site_id: old.site_id, ixc_id: old.ixc_id,
                  structure_id: old.structure_id, active_key: uispId + ':' + incident.device_id } });
                await tx.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id },
                  data: { ticket_id: fresh.id, previous_up_at: null } });
                return fresh;
              });
              ticket = await this.ensureRemote(next, incident, config.ticket_assunto_id, config.ticket_setor_id, config.filial_id, null);
              if (!await this.deliver(ticket, incident, 'DOWN', null))
                throw new Error('Novo atendimento encerrado antes de registrar a queda.');
            }
            await this.db.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id }, data: { down_delivered_at: new Date() } });
          }
          if (incident.resolved_at && !occurrence.up_delivered_at && !occurrence.up_skipped) {
            const delivered = await this.deliver(ticket, incident, 'UP', occurrence.previous_up_at);
            await this.db.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id },
              data: delivered ? { up_delivered_at: new Date() } : { up_skipped: true } });
          }
        } catch (error) {
          blocked.add(incident.device_id);
          if (errors.length < 8) errors.push(incident.device_name + ': ' + (error instanceof Error ? error.message : 'Falha no IXC.'));
        }
      }
      await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, ticket_lease_token: token },
        data: { ticket_last_run_at: new Date(), ticket_last_error: errors.length ? errors.join(' | ').slice(0, 700) : null } });
    } finally {
      await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, ticket_lease_token: token },
        data: { ticket_lease_token: null, ticket_lease_until: null } });
    }
  }
}
