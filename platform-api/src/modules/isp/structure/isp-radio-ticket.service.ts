import { BadRequestException, ConflictException, Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { IspRadioHealthEvent, IspRadioIncident, IspRadioTicket } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { appendRadioDown, appendRadioOnline, compactRadioLines, downTextCandidates, eventMarker, expandRadioLines, normalizeRadioEvent, radioEventText, removePopAnnotations, repairRadioLayout, TicketRow } from './isp-radio-ticket.logic';
import { repairLegacyEvidence, stripUnavailableLatency } from './isp-radio-alert.logic';
import { IspRadioOsFollowupService } from './isp-radio-os-followup.service';
type TicketIncident = Pick<IspRadioIncident, 'id' | 'device_name' | 'site_name' | 'opened_at' | 'resolved_at' | 'kind' | 'diagnostics'>;

const numeric = (value: unknown, label: string) => {
  const id = String(value ?? '').trim();
  if (!/^[1-9]\d*$/.test(id)) throw new BadRequestException(label + ' inválido.');
  return id;
};
const ticketMarker = (id: string) => '[IASTUDIO-RADIO-TICKET:' + id + ']';
const osMarker = (id: string) => '[IASTUDIO-RADIO-OS:' + id + ']';
class MissingIxcOsError extends Error {
  constructor(readonly ticket: IspRadioTicket) {
    super('OS IXC #' + ticket.ixc_os_id + ' não encontrada.');
  }
}
function removeLegacyMarkers(message: string, ticketId: string, incidentIds: string[]) {
  const markers = new Set([osMarker(ticketId), ...incidentIds.flatMap((id) => [eventMarker(id, 'DOWN'), eventMarker(id, 'UP')])]);
  if (!message.split('\n').some((line) => markers.has(line.trim()))) return message;
  return message.split('\n').filter((line) => !markers.has(line.trim())).join('\n').trim();
}

function osUpdateFields(row: TicketRow, ticket: IspRadioTicket): TicketRow {
  const assunto = numeric(row.id_assunto, 'Assunto da OS existente');
  const setor = numeric(row.setor, 'Setor da OS existente');
  const prioridade = String(row.prioridade ?? '').trim();
  if (!prioridade || !row.status) throw new Error('IXC não retornou status ou prioridade da OS.');
  return { tipo: 'E', id_estrutura: ticket.structure_id, id_assunto: assunto, setor,
    status: row.status, prioridade, origem_endereco: 'M', origem_endereco_estrutura: 'E',
    ...(row.id_filial ? { id_filial: row.id_filial } : {}) };
}
function osState(row: TicketRow): 'open' | 'closed' | 'unknown' {
  const status = String(row.status ?? '').trim().toUpperCase();
  if (['F', 'C', 'CA', 'RAG', 'X'].includes(status)) return 'closed';
  if (['A', 'AG', 'AN', 'AS', 'EN', 'EX', 'DE'].includes(status)) return 'open';
  return 'unknown';
}

@Injectable()
export class IspRadioTicketService {
  constructor(private readonly db: PrismaService, private readonly ixc: ConnectionsService,
    @Optional() private readonly followup?: IspRadioOsFollowupService) {}

  async config(uispId: string) {
    const c = await this.db.ispStructureSyncConfig.findUnique({ where: { uisp_id: uispId } });
    const pending = await this.db.ispRadioTicket.findMany({ where: { connection_id: uispId, ixc_os_id: null, OR: [
      { ixc_ticket_id: null, create_attempt_at: { not: null } },
      { ixc_os_id: null, os_create_attempt_at: { not: null } }] },
      select: { id: true, device_id: true, create_attempt_at: true, os_create_attempt_at: true, ixc_os_id: true } });
    return { config: c ? { enabled: c.tickets_enabled, assunto_id: c.ticket_assunto_id,
      setor_id: c.os_setor_id, last_run_at: c.ticket_last_run_at, last_error: c.ticket_last_error, pending } : null };
  }

  async retryCreation(uispId: string, ticketId: string, confirmed: unknown) {
    if (confirmed !== true) throw new BadRequestException('Confirme a verificação no IXC.');
    const ticket = await this.db.ispRadioTicket.findFirst({ where: { id: ticketId, connection_id: uispId } });
    const attempt = ticket?.os_create_attempt_at ?? ticket?.create_attempt_at;
    if (!ticket || ticket.ixc_os_id || !attempt || Date.now() - attempt.getTime() < 300000)
      throw new ConflictException('A tentativa ainda está em andamento ou já foi confirmada.');
    if (ticket.os_create_attempt_at) {
      const occurrence = await this.db.ispRadioTicketOccurrence.findFirst({ where: { ticket_id: ticket.id }, include: { incident: true } });
      const found = await this.recoverOs(ticket, occurrence?.incident, occurrence?.previous_up_at ?? null);
      await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: found
        ? { ixc_os_id: numeric(found.id, 'ID da OS') } : { os_create_attempt_at: null } });
      return this.config(uispId);
    }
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
    const setor = input.enabled ? numeric(input.setor_id, 'Setor da OS') : c.os_setor_id;
    if (input.enabled) {
      // Confirma os cadastros na conexão selecionada antes de habilitar gravações.
      await this.lookup(c.ixc_id, 'su_oss_assunto', assunto!);
      await this.lookup(c.ixc_id, 'empresa_setor', setor!);
    }
    await this.db.ispStructureSyncConfig.update({ where: { uisp_id: uispId }, data: {
      tickets_enabled: input.enabled, ticket_assunto_id: assunto, os_setor_id: setor,
      ...(input.enabled && (!c.tickets_enabled || !c.os_enabled_at) ? { os_enabled_at: new Date() } : {}),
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

  private async recoverOs(ticket: IspRadioTicket, incident?: TicketIncident, previous: Date | null = null, initialMessage?: string) {
    const matches: TicketRow[] = [];
    const health = await this.db.ispRadioHealthEvent.findFirst({ where: { ticket_id: ticket.id }, orderBy: { observed_at: 'asc' } });
    const expected = [...(incident ? downTextCandidates(incident, previous) : []),
      ...(initialMessage ? [initialMessage] : []), ...(health ? [health.message] : [])];
    for (let page = 1; page <= 100; page++) {
      const rows = await this.list(ticket.ixc_id, 'su_oss_chamado', 'id_estrutura', ticket.structure_id, page);
      matches.push(...rows.filter((r) => {
        const message = String(r.mensagem ?? '');
        return message.includes(osMarker(ticket.id)) || (String(r.id_estrutura) === ticket.structure_id &&
          String(r.tipo).toUpperCase() === 'E' && expected.some((text) => message.includes(text)));
      }));
      if (rows.length < 200) {
        if (matches.length > 1) throw new Error('Mais de uma OS corresponde à tentativa. Confira o IXC.');
        return matches[0];
      }
    }
    throw new Error('Não foi possível concluir a busca de OS no IXC.');
  }

  private async remoteOs(ticket: IspRadioTicket) {
    if (!ticket.ixc_os_id) throw new Error('OS IXC ainda não confirmada.');
    const rows = await this.list(ticket.ixc_id, 'su_oss_chamado', 'id', ticket.ixc_os_id);
    const row = rows.find((r) => String(r.id) === ticket.ixc_os_id);
    if (!row) {
      // Uma inserção recente pode ainda não estar visível na consulta do IXC.
      if (ticket.os_create_attempt_at && Date.now() - ticket.os_create_attempt_at.getTime() < 300000)
        throw new Error('OS recém-criada ainda não disponível no IXC.');
      throw new MissingIxcOsError(ticket);
    }
    const structure = String(row.id_estrutura ?? '').trim(), type = String(row.tipo ?? '').trim().toUpperCase();
    if (structure === ticket.structure_id && type === 'E') return row;
    if ((!structure || structure === ticket.structure_id) && (!type || type === 'E') && (!structure || !type)) {
      const matches = async (id: string, kind: string) => {
        const result = await this.ixc.execute(ticket.ixc_id, 'ixc.listar', {
          tabela: 'su_oss_chamado', qtype: 'su_oss_chamado.id', query: ticket.ixc_os_id, oper: '=',
          rp: '200', page: '1', grid_param: [
            { TB: 'su_oss_chamado.id_estrutura', OP: '=', P: id },
            { TB: 'su_oss_chamado.tipo', OP: '=', P: kind },
          ],
        }) as { data?: TicketRow[] };
        return Array.isArray(result.data) && result.data.some((r) => String(r.id) === ticket.ixc_os_id);
      };
      if (await matches(ticket.structure_id, 'E') && !await matches('0', 'E') && !await matches(ticket.structure_id, 'C'))
        return { ...row, id_estrutura: ticket.structure_id, tipo: 'E' };
    }
    throw new Error('OS #' + ticket.ixc_os_id + ': vínculo com a estrutura não confirmado no IXC.');
  }

  private async forgetMissingOs(ticket: IspRadioTicket) {
    await this.db.$transaction(async (tx) => {
      const removed = await tx.ispRadioTicket.updateMany({ where: { id: ticket.id, ixc_os_id: ticket.ixc_os_id },
        data: { ixc_os_id: null, active_key: null, os_create_attempt_at: null, closed_at: new Date(),
          os_markers_cleaned_at: new Date() } });
      if (removed.count) await tx.ispRadioTicketOccurrence.updateMany({ where: { ticket_id: ticket.id },
        data: { up_skipped: true } });
      if (removed.count) await tx.ispRadioIncident.updateMany({ where: { status: 'OPEN', last_observed_state: 'missing',
        ticket_occurrence: { is: { ticket_id: ticket.id } } },
        data: { status: 'RESOLVED', resolved_at: new Date(), active_key: null, ticket_suppressed: false } });
    });
  }

  private async closeMissingIncident(incident: IspRadioIncident) {
    await this.db.$transaction(async (tx) => {
      const result = await tx.ispRadioIncident.updateMany({ where: { id: incident.id, status: 'OPEN',
        last_observed_state: 'missing' }, data: { status: 'RESOLVED', resolved_at: new Date(),
        active_key: null, ticket_suppressed: false } });
      if (result.count) await tx.ispRadioTicketOccurrence.updateMany({ where: { incident_id: incident.id },
        data: { up_skipped: true } });
    });
  }

  private async structureTicket(uispId: string, ixcId: string, structureId: string, siteId: string, deviceId: string) {
    const candidates = await this.db.ispRadioTicket.findMany({ where: { connection_id: uispId,
      ixc_id: ixcId, structure_id: structureId,
      OR: [{ active_key: { not: null } }, { ixc_os_id: { not: null } }] },
      orderBy: [{ created_at: 'asc' }, { id: 'asc' }] });
    let pending: IspRadioTicket | null = null;
    for (const candidate of candidates) {
      if (!candidate.ixc_os_id) {
        if (pending && candidate.os_create_attempt_at && pending.os_create_attempt_at)
          throw new Error('Há tentativas de OS pendentes para esta estrutura. Confira o IXC.');
        if (!pending || candidate.os_create_attempt_at) pending = candidate;
        continue;
      }
      let state: ReturnType<typeof osState>;
      try {
        const row = await this.remoteOs(candidate);
        state = osState(row);
        if (state === 'closed') await this.followup?.observe(candidate, row, true);
      }
      catch (error) {
        if (!(error instanceof MissingIxcOsError)) throw error;
        await this.forgetMissingOs(error.ticket);
        continue;
      }
      if (state === 'unknown') throw new Error('Estado da OS IXC não reconhecido.');
      if (state === 'open') return candidate;
      await this.db.ispRadioTicket.update({ where: { id: candidate.id }, data: { active_key: null, closed_at: new Date() } });
    }
    if (pending) return pending;
    return this.db.ispRadioTicket.create({ data: { connection_id: uispId, device_id: deviceId, site_id: siteId,
      ixc_id: ixcId, structure_id: structureId, active_key: uispId + ':structure:' + structureId, notify_on_open: true } });
  }

  private async ensureRemote(ticket: IspRadioTicket, incident: TicketIncident, assunto: string, setor: string, filial: string,
    previous: Date | null, initialMessage?: string) {
    if (ticket.ixc_os_id) return ticket;
    let found: TicketRow | undefined;
    const first = ticket.os_create_attempt_at || initialMessage
      ? await this.db.ispRadioTicketOccurrence.findFirst({ where: { ticket_id: ticket.id },
        orderBy: { incident: { opened_at: 'asc' } }, include: { incident: true } }) : null;
    if (ticket.os_create_attempt_at) {
      found = await this.recoverOs(ticket, first?.incident ?? incident, first?.previous_up_at ?? previous, initialMessage);
    }
    if (found) {
      ticket = await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { ixc_os_id: numeric(found.id, 'ID da OS') } });
    } else {
      if (ticket.os_create_attempt_at)
        throw new Error('Criação sem confirmação. Confira o IXC antes de autorizar nova tentativa.');
      ticket = await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { os_create_attempt_at: new Date() } });
      const response = await this.ixc.execute(ticket.ixc_id, 'ixc.inserir', { tabela: 'su_oss_chamado', dados: {
        tipo: 'E', id_estrutura: ticket.structure_id, id_filial: filial, id_assunto: assunto,
        setor, origem_endereco: 'M', origem_endereco_estrutura: 'E', prioridade: 'N',
        status: 'A', gera_comissao: 'N', liberado: '1', origem_cadastro: 'P',
        mensagem: first ? compactRadioLines(radioEventText(first.incident, 'DOWN', first.previous_up_at), first.incident) :
          initialMessage ?? compactRadioLines(radioEventText(incident, 'DOWN', previous), incident),
      } }) as TicketRow;
      ticket = await this.db.ispRadioTicket.update({ where: { id: ticket.id },
        data: { ixc_os_id: numeric(response?.id ?? response?.id_gerado, 'ID da OS'), os_markers_cleaned_at: new Date() } });
    }
    await this.remoteOs(ticket);
    return ticket;
  }

  private async deliver(ticket: IspRadioTicket, incident: IspRadioIncident, kind: 'DOWN' | 'UP', previous: Date | null, formatOnly = false) {
    if (ticket.ixc_os_id) {
      const row = await this.remoteOs(ticket);
      if (typeof row.mensagem !== 'string') throw new Error('IXC não retornou a mensagem da OS.');
      if (osState(row) === 'open' && ticket.notify_on_open && !ticket.notification_initialized_at)
        await this.notifyLegacyOpening(ticket, incident);
      const original = row.mensagem;
      const completed = incident.resolved_at ? await this.db.ispRadioTicketOccurrence.count({
        where: { ticket_id: ticket.id, incident: { device_id: incident.device_id, resolved_at: { not: null } } },
      }) : undefined;
      const repaired = incident.resolved_at ? repairRadioLayout(original, incident, completed) : null;
      let message: string;
      if (formatOnly && incident.resolved_at) {
        // Um bloco sem identificação completa permanece intacto.
        message = repaired ?? original;
      } else {
        const normalized = normalizeRadioEvent(expandRadioLines(original, incident), incident, previous);
        const edited = formatOnly ? normalized : kind === 'UP' ? appendRadioOnline(normalized, incident, previous)
          : appendRadioDown(normalized, incident, previous);
        message = compactRadioLines(edited, incident);
        if (incident.resolved_at) message = repairRadioLayout(message, incident, completed) ?? message;
      }
      if (message === original) return true;
      const state = osState(row);
      if (state === 'closed') return false;
      if (state !== 'open') throw new Error('Estado da OS IXC não reconhecido.');
      // O IXC pode validar campos obrigatórios também no PUT. Preserve os
      // valores atuais da OS, incluindo alterações feitas pela equipe.
      await this.ixc.execute(ticket.ixc_id, 'ixc.editar', { tabela: 'su_oss_chamado', id: ticket.ixc_os_id,
        dados: { ...osUpdateFields(row, ticket), mensagem: message } });
      if (String((await this.remoteOs(ticket)).mensagem ?? '') !== message)
        throw new Error('IXC não confirmou a anotação da OS.');
      return true;
    }
    throw new Error('OS IXC ainda não confirmada. O atendimento legado será preservado.');
  }

  private async notifyLegacyOpening(ticket: IspRadioTicket, incident: IspRadioIncident) {
    await this.db.$transaction(async tx => {
      const claimed = await tx.ispRadioTicket.updateMany({ where: { id: ticket.id, notification_initialized_at: null,
        closed_at: null, notify_on_open: true }, data: { notification_initialized_at: new Date() } });
      if (!claimed.count) return;
      const routes = await tx.ispWhatsappGroupRoute.findMany({ where: { uisp_id: ticket.connection_id, enabled: true } });
      if (routes.length) await tx.ispWhatsappGroupEvent.createMany({ skipDuplicates: true,
        data: routes.map(route => ({ route_id: route.id, site_id: 'os:' + ticket.id, revision: 1,
          body: '🔴 OS IXC #' + ticket.ixc_os_id + ' aberta · ' + (incident.site_name ?? incident.device_name) +
            '\n' + radioEventText(incident, 'DOWN', null) })) });
    });
  }

  private async renew(uispId: string, token: string) {
    const r = await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, tickets_enabled: true,
      ticket_lease_token: token, ticket_lease_until: { gt: new Date() } },
      data: { ticket_lease_until: new Date(Date.now() + 180000) } });
    if (!r.count) throw new ConflictException('Automação desativada ou execução sem exclusividade.');
  }

  private async refreshClosedEpisodes(uispId: string, token: string, errors: string[]) {
    const linked = await this.db.ispRadioAlertEpisode.findMany({ where: { connection_id: uispId,
      closed_at: null, ticket_id: { not: null } }, select: { ticket_id: true } });
    const ids = [...new Set(linked.flatMap(e => e.ticket_id ? [e.ticket_id] : []))];
    if (!ids.length && !this.followup) return;
    const tickets = await this.db.ispRadioTicket.findMany({ where: { connection_id: uispId,
      ...(!this.followup ? { id: { in: ids } } : {}), closed_at: null,
      ixc_os_id: { not: null } } });
    for (const ticket of tickets) {
      await this.renew(uispId, token);
      try {
        let closed = false;
        try {
          const row = await this.remoteOs(ticket);
          const state = osState(row);
          closed = state === 'closed';
          if (state !== 'unknown') await this.followup?.observe(ticket, row, closed);
        }
        catch (error) {
          if (!(error instanceof MissingIxcOsError)) throw error;
          await this.forgetMissingOs(ticket);
          closed = true;
        }
        if (!closed) continue;
        await this.retireTicketEpisodes(uispId, ticket.id);
      } catch (error) {
        if (errors.length < 8) errors.push('OS #' + ticket.ixc_os_id + ': ' +
          (error instanceof Error ? error.message : 'Falha ao consultar encerramento.'));
      }
    }
  }

  private async retireTicketEpisodes(uispId: string, ticketId: string) {
    if (this.followup) {
      const ticket = await this.db.ispRadioTicket.findUnique({ where: { id: ticketId } });
      if (ticket?.ixc_os_id && !ticket.closed_at) {
        const row = await this.remoteOs(ticket);
        if (osState(row) === 'closed') await this.followup.observe(ticket, row, true);
      }
    }
    await this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'uisp-radio:' + uispId}))::text AS acquired`;
      const episodes = await tx.ispRadioAlertEpisode.findMany({ where: { ticket_id: ticketId, closed_at: null },
        select: { device_id: true } });
      const at = new Date();
      await tx.ispRadioTicket.updateMany({ where: { id: ticketId, closed_at: null },
        data: { active_key: null, closed_at: at } });
      await tx.ispRadioAlertEpisode.updateMany({ where: { ticket_id: ticketId, closed_at: null },
        data: { active_key: null, closed_at: at } });
      await tx.ispRadioAlertWatch.updateMany({ where: { connection_id: uispId,
        device_id: { in: episodes.map(e => e.device_id) }, OR: [{ communication_active: true }, { latency_active: true }] },
        data: { blocked_until_clear: true, current_kind: null } });
    });
  }

  private async cleanLegacyMarkers(ticket: IspRadioTicket, incidentIds: string[]) {
    const row = await this.remoteOs(ticket);
    if (typeof row.mensagem !== 'string') throw new Error('IXC não retornou a mensagem da OS.');
    const cleaned = removeLegacyMarkers(row.mensagem, ticket.id, incidentIds);
    if (cleaned !== row.mensagem) {
      await this.ixc.execute(ticket.ixc_id, 'ixc.editar', { tabela: 'su_oss_chamado', id: ticket.ixc_os_id,
        dados: { ...osUpdateFields(row, ticket), mensagem: cleaned } });
      const confirmed = await this.remoteOs(ticket);
      if (confirmed.mensagem !== cleaned) throw new Error('IXC não confirmou a limpeza da mensagem da OS.');
    }
    await this.db.ispRadioTicket.update({ where: { id: ticket.id }, data: { os_markers_cleaned_at: new Date() } });
  }

  private async retirePopAnnotation(ticket: IspRadioTicket, incident: IspRadioIncident, previous: Date | null) {
    if (!ticket.ixc_os_id) return true;
    const row = await this.remoteOs(ticket);
    if (osState(row) === 'closed') return true;
    if (osState(row) !== 'open' || typeof row.mensagem !== 'string')
      throw new Error('Não foi possível confirmar a mensagem da OS.');
    const cleaned = removePopAnnotations(row.mensagem, incident, previous);
    // Aguarda a anotação dos equipamentos antes de retirar o único texto existente.
    if (!cleaned) return false;
    if (cleaned !== row.mensagem) {
      await this.ixc.execute(ticket.ixc_id, 'ixc.editar', { tabela: 'su_oss_chamado', id: ticket.ixc_os_id,
        dados: { ...osUpdateFields(row, ticket), mensagem: cleaned } });
      if (String((await this.remoteOs(ticket)).mensagem ?? '') !== cleaned)
        throw new Error('IXC não confirmou a atualização da OS.');
    }
    return true;
  }

  private async processHealth(uispId: string, config: {
    ixc_id: string; filial_id: string; ticket_assunto_id: string; os_setor_id: string; os_enabled_at: Date;
  }, token: string, errors: string[]) {
    const events = await this.db.ispRadioHealthEvent.findMany({ where: { connection_id: uispId,
      ixc_delivered_at: null, OR: [{ observed_at: { gte: config.os_enabled_at } }, { episode_id: { not: null } }] },
      orderBy: [{ observed_at: 'asc' }, { id: 'asc' }], take: 100 });
    for (const storedEvent of events) {
      const event = { ...storedEvent, message: repairLegacyEvidence(stripUnavailableLatency(storedEvent.message)) };
      await this.renew(uispId, token);
      try {
        const episode = event.episode_id ? await this.db.ispRadioAlertEpisode.findUnique({ where: { id: event.episode_id } }) : null;
        const bodyOnly = (text: string) => episode?.legacy_incident_id && text.startsWith(event.device_name + '\n')
          ? text.slice(event.device_name.length + 1) : text;
        const eventBody = bodyOnly(event.message);
        const previousBody = event.previous_message ? bodyOnly(event.previous_message) : null;
        if (event.episode_id) {
          const earlier = await this.db.ispRadioHealthEvent.findFirst({ where: { episode_id: event.episode_id,
            ixc_delivered_at: null, observed_at: { lt: event.observed_at } } });
          if (earlier) continue;
          if (!episode || event.observed_at < config.os_enabled_at && (!episode.condition_active || episode.closed_at)) {
            await this.db.ispRadioHealthEvent.update({ where: { id: event.id }, data: { ixc_delivered_at: new Date() } });
            continue;
          }
        }
        if (!event.site_id) throw new Error('Equipamento sem site associado.');
        const binding = await this.db.ispStructureBinding.findFirst({ where: { uisp_id: uispId,
          ixc_id: config.ixc_id, site_id: event.site_id, state: 'ACTIVE', active_key: { not: null } } });
        if (!binding?.ixc_structure_id) throw new Error('Site sem estrutura ativa no IXC.');
        const linkedId = episode?.ticket_id ?? event.ticket_id;
        let ticket = linkedId ? await this.db.ispRadioTicket.findUnique({ where: { id: linkedId } }) : null;
        if (event.format_only) {
          if (ticket?.ixc_os_id && !ticket.closed_at && previousBody) {
            const row = await this.remoteOs(ticket);
            if (osState(row) === 'open' && typeof row.mensagem === 'string' && row.mensagem.includes(previousBody)) {
              const message = row.mensagem.replace(previousBody, eventBody);
              await this.ixc.execute(ticket.ixc_id, 'ixc.editar', { tabela: 'su_oss_chamado', id: ticket.ixc_os_id,
                dados: { ...osUpdateFields(row, ticket), mensagem: message } });
              if (!String((await this.remoteOs(ticket)).mensagem ?? '').includes(eventBody))
                throw new Error('IXC não confirmou a correção de formato.');
            }
          }
          if (ticket) await this.finishHealth(event, ticket);
          else await this.db.ispRadioHealthEvent.update({ where: { id: event.id }, data: { ixc_delivered_at: new Date() } });
          continue;
        }
        if (episode && ticket?.closed_at) {
          await this.retireTicketEpisodes(uispId, ticket.id);
          await this.db.ispRadioHealthEvent.update({ where: { id: event.id }, data: { ixc_delivered_at: new Date() } });
          continue;
        }
        if (episode && ticket && episode.ticket_id !== ticket.id)
          await this.db.ispRadioAlertEpisode.update({ where: { id: episode.id }, data: { ticket_id: ticket.id } });
        if (ticket?.ixc_os_id) {
          const row = await this.remoteOs(ticket);
          if (osState(row) === 'closed' && episode) {
            await this.retireTicketEpisodes(uispId, ticket.id);
            await this.db.ispRadioHealthEvent.update({ where: { id: event.id }, data: { ixc_delivered_at: new Date() } });
            continue;
          }
          if (osState(row) === 'closed') ticket = null;
          else if (osState(row) !== 'open') throw new Error('Estado da OS IXC não reconhecido.');
          else if (String(row.mensagem ?? '').includes(eventBody)) {
            await this.finishHealth(event, ticket);
            continue;
          }
        }
        if (!ticket) {
          ticket = await this.structureTicket(uispId, config.ixc_id, binding.ixc_structure_id, event.site_id, event.device_id);
          await this.db.ispRadioHealthEvent.update({ where: { id: event.id }, data: { ticket_id: ticket.id } });
          if (episode) await this.db.ispRadioAlertEpisode.update({ where: { id: episode.id }, data: { ticket_id: ticket.id } });
        }
        const incident: TicketIncident = { id: event.id, device_name: event.device_name, site_name: event.site_name,
          opened_at: event.observed_at, resolved_at: null, kind: 'DEVICE', diagnostics: null };
        ticket = await this.ensureRemote(ticket, incident, config.ticket_assunto_id, config.os_setor_id,
          config.filial_id, null, event.message);
        const row = await this.remoteOs(ticket);
        if (!String(row.mensagem ?? '').includes(eventBody)) {
          if (osState(row) !== 'open' || typeof row.mensagem !== 'string') throw new Error('OS IXC indisponível para anotação.');
          let message = previousBody && row.mensagem.includes(previousBody)
            ? row.mensagem.replace(previousBody, eventBody)
            : [row.mensagem, event.message].filter(Boolean).join('\n\n');
          if (episode?.legacy_incident_id && (!previousBody || !row.mensagem.includes(previousBody))) {
            const legacy = await this.db.ispRadioIncident.findUnique({ where: { id: episode.legacy_incident_id } });
            if (legacy?.resolved_at) message = repairRadioLayout(row.mensagem, legacy, undefined, event.message) ?? message;
          }
          await this.ixc.execute(ticket.ixc_id, 'ixc.editar', { tabela: 'su_oss_chamado', id: ticket.ixc_os_id,
            dados: { ...osUpdateFields(row, ticket), mensagem: message } });
          if (!String((await this.remoteOs(ticket)).mensagem ?? '').includes(eventBody))
            throw new Error('IXC não confirmou a anotação de saúde.');
        }
        await this.finishHealth(event, ticket);
      } catch (error) {
        if (error instanceof MissingIxcOsError) {
          await this.forgetMissingOs(error.ticket);
          await this.db.ispRadioHealthEvent.update({ where: { id: event.id }, data: event.episode_id
            ? { ixc_delivered_at: new Date() } : { ticket_id: null } });
        }
        if (errors.length < 8) errors.push(event.device_name + ': ' + (error instanceof Error ? error.message : 'Falha no IXC.'));
      }
    }
  }

  private async finishHealth(event: IspRadioHealthEvent, ticket: IspRadioTicket) {
    if (!event.episode_id || event.format_only) {
      await this.db.ispRadioHealthEvent.update({ where: { id: event.id }, data: { ixc_delivered_at: new Date() } });
      return;
    }
    await this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'isp-ticket-notify:' + ticket.id}))::text AS acquired`;
      const current = await tx.ispRadioTicket.findUnique({ where: { id: ticket.id } });
      const episode = await tx.ispRadioAlertEpisode.findUnique({ where: { id: event.episode_id! } });
      if (!current?.ixc_os_id || current.closed_at || !episode) throw new Error('OS não confirmada para notificação.');
      const condition = episode.kind === 'COMMUNICATION' || episode.kind === 'LATENCY';
      const delta = condition ? Math.max(0, (event.cycle_count ?? 0) - episode.accounted_cycles) : 0;
      const total = current.completed_cycles + delta;
      const first = !current.notification_initialized_at && current.notify_on_open;
      const latency = episode.kind === 'LATENCY';
      const categoryTotal = (latency ? current.latency_cycles : current.communication_cycles) + delta;
      if (delta) await tx.ispRadioAlertEpisode.update({ where: { id: episode.id }, data: { accounted_cycles: { increment: delta } } });
      await tx.ispRadioTicket.update({ where: { id: current.id }, data: {
        completed_cycles: total, notification_initialized_at: current.notification_initialized_at ?? new Date(),
        ...(condition ? latency ? { latency_cycles: categoryTotal } : { communication_cycles: categoryTotal } : {}) } });
      if (first) {
        const routes = await tx.ispWhatsappGroupRoute.findMany({ where: { uisp_id: event.connection_id, enabled: true } });
        const notices = [
          ...(first ? [{ revision: 1, body: '🔴 OS IXC #' + current.ixc_os_id + ' aberta · ' +
            (event.site_name ?? event.device_name) + '\n' + event.message }] : []),
        ];
        if (routes.length) await tx.ispWhatsappGroupEvent.createMany({ skipDuplicates: true,
          data: routes.flatMap(route => notices.map(n => ({ ...n, route_id: route.id, site_id: 'os:' + current.id }))) });
      }
      await tx.ispRadioHealthEvent.update({ where: { id: event.id }, data: { ixc_delivered_at: new Date() } });
    });
  }

  async process(uispId: string) {
    const config = await this.db.ispStructureSyncConfig.findUnique({ where: { uisp_id: uispId } });
    if (!config?.enabled || !config.tickets_enabled || !config.tickets_enabled_at) return;
    if (!config.ticket_assunto_id || !config.os_setor_id || !config.os_enabled_at) {
      await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId }, data: {
        ticket_last_error: 'Selecione o assunto e o setor de ordens de serviço do IXC para ativar a abertura de OS.' } });
      return;
    }
    const token = randomUUID();
    const acquired = await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId,
      tickets_enabled: true, OR: [{ ticket_lease_until: null }, { ticket_lease_until: { lt: new Date() } }] },
      data: { ticket_lease_token: token, ticket_lease_until: new Date(Date.now() + 180000) } });
    if (!acquired.count) return;
    const errors: string[] = [];
    try {
      await this.refreshClosedEpisodes(uispId, token, errors);
      // Corrige mensagens antigas de OS abertas uma vez por ocorrência.
      const unformatted = await this.db.ispRadioTicketOccurrence.findMany({ where: {
        OR: [{ message_normalized_at: null }, { line_formatted_at: null }, { diagnostic_wording_at: null },
          { diagnostic_layout_at: null }],
        ticket: { connection_id: uispId, ixc_os_id: { not: null }, closed_at: null },
      }, include: { incident: true, ticket: true }, orderBy: { incident: { opened_at: 'asc' } }, take: 100 });
      for (const occurrence of unformatted) {
        await this.renew(uispId, token);
        try {
          const { incident, ticket, previous_up_at: previous } = occurrence;
          let done = true;
          if (incident.kind === 'POP') done = await this.retirePopAnnotation(ticket, incident, previous);
          else {
            const open = await this.deliver(ticket, incident, 'DOWN', previous, true);
            if (open && incident.resolved_at && occurrence.up_delivered_at && !occurrence.up_skipped)
              await this.deliver(ticket, incident, 'UP', previous);
          }
          if (done) await this.db.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id },
            data: { message_normalized_at: new Date(), line_formatted_at: new Date(), diagnostic_wording_at: new Date(),
              diagnostic_layout_at: new Date() } });
        } catch (error) {
          if (error instanceof MissingIxcOsError) { await this.forgetMissingOs(error.ticket); continue; }
          if (errors.length < 8) errors.push('OS #' + occurrence.ticket.ixc_os_id + ': ' +
            (error instanceof Error ? error.message : 'Falha na atualização da mensagem.'));
        }
      }
      // Remove apenas marcadores de OS vinculadas e ocorrências conhecidas.
      // O texto operacional e o status do IXC são preservados.
      const legacy = await this.db.ispRadioTicket.findMany({ where: { connection_id: uispId,
        ixc_os_id: { not: null }, os_markers_cleaned_at: null },
        include: { occurrences: { select: { incident_id: true } } }, orderBy: { created_at: 'asc' }, take: 25 });
      for (const ticket of legacy) {
        await this.renew(uispId, token);
        try { await this.cleanLegacyMarkers(ticket, ticket.occurrences.map((o) => o.incident_id)); }
        catch (error) {
          if (error instanceof MissingIxcOsError) { await this.forgetMissingOs(error.ticket); continue; }
          if (errors.length < 8) errors.push('OS #' + ticket.ixc_os_id + ': ' + (error instanceof Error ? error.message : 'Falha na limpeza.'));
        }
      }
      const incidents = await this.db.ispRadioIncident.findMany({ where: { connection_id: uispId, episode_managed: false,
        OR: [{ status: 'OPEN' }, { opened_at: { gte: config.os_enabled_at } }, { ticket_occurrence: { isNot: null } }],
        AND: [{ OR: [{ kind: { in: ['DEVICE', 'AP', 'POP'] }, ticket_suppressed: false },
          { ticket_occurrence: { isNot: null } }] }, { OR: [{ ticket_occurrence: null }, { status: 'RESOLVED',
          ticket_occurrence: { up_delivered_at: null, up_skipped: false } },
          { ticket_occurrence: { down_delivered_at: null, up_skipped: false } },
          { status: 'OPEN', ticket_occurrence: { is: { up_skipped: false } } },
          { kind: 'POP', ticket_occurrence: { is: { up_skipped: false } } }] },
          { OR: [{ status: 'RESOLVED' }, { last_observed_state: 'offline' }, { ticket_occurrence: { isNot: null } }] }] },
        orderBy: [{ opened_at: 'asc' }, { id: 'asc' }] });
      const blocked = new Set<string>();
      for (const incident of incidents) {
        await this.renew(uispId, token);
        if (blocked.has(incident.device_id)) continue;
        try {
          let occurrence = await this.db.ispRadioTicketOccurrence.findUnique({ where: { incident_id: incident.id },
            include: { ticket: true } });
          if (occurrence?.up_skipped) continue;
          if (occurrence?.ticket.ixc_os_id && incident.status === 'OPEN' && incident.last_observed_state === 'missing') {
            if (osState(await this.remoteOs(occurrence.ticket)) === 'closed') {
              await this.closeMissingIncident(incident);
              continue;
            }
          }
          if (incident.kind === 'POP') {
            if (occurrence && await this.retirePopAnnotation(occurrence.ticket, incident, occurrence.previous_up_at))
              await this.db.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id }, data: { up_skipped: true } });
            continue;
          }
          if (!occurrence) {
            if (!incident.site_id) throw new Error('Rádio sem site associado.');
            const binding = await this.db.ispStructureBinding.findFirst({ where: { uisp_id: uispId,
              ixc_id: config.ixc_id, site_id: incident.site_id, state: 'ACTIVE', active_key: { not: null } } });
            if (!binding?.ixc_structure_id) throw new Error('Site ainda sem estrutura ativa vinculada no IXC.');
            const ticket = await this.structureTicket(uispId, config.ixc_id, binding.ixc_structure_id, incident.site_id, incident.device_id);
            const prev = await this.db.ispRadioTicketOccurrence.findFirst({ where: { ticket_id: ticket.id,
              incident: { device_id: incident.device_id, resolved_at: { not: null } } }, orderBy: { incident: { opened_at: 'desc' } },
              include: { incident: true } });
            occurrence = await this.db.ispRadioTicketOccurrence.create({ data: { incident_id: incident.id,
              ticket_id: ticket.id, previous_up_at: prev?.incident.resolved_at }, include: { ticket: true } });
          }
          let ticket = occurrence.ticket;
          if (ticket.ixc_os_id && osState(await this.remoteOs(ticket)) === 'open') {
            const shared = await this.structureTicket(uispId, ticket.ixc_id, ticket.structure_id, ticket.site_id, incident.device_id);
            if (shared.id !== ticket.id) {
              const oldId = ticket.id;
              occurrence = await this.db.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id },
                data: { ticket_id: shared.id, down_delivered_at: null, up_delivered_at: null, up_skipped: false },
                include: { ticket: true } });
              ticket = occurrence.ticket;
              if (!await this.db.ispRadioTicketOccurrence.count({ where: { ticket_id: oldId } }))
                await this.db.ispRadioTicket.update({ where: { id: oldId }, data: { active_key: null } });
            }
          }
          // Incidentes antigos já normalizados preservam o atendimento legado.
          // Nenhuma OS retroativa é criada.
          if (!ticket.ixc_os_id && incident.status === 'RESOLVED') {
            await this.db.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id }, data: { up_skipped: true } });
            continue;
          }
          if (!ticket.ixc_os_id && incident.status === 'OPEN') {
            ticket = await this.ensureRemote(ticket, incident, config.ticket_assunto_id, config.os_setor_id, config.filial_id, occurrence.previous_up_at);
          }
          if (!occurrence.down_delivered_at) {
            ticket = await this.ensureRemote(ticket, incident, config.ticket_assunto_id, config.os_setor_id, config.filial_id, occurrence.previous_up_at);
            if (!await this.deliver(ticket, incident, 'DOWN', occurrence.previous_up_at)) {
              // A equipe pode encerrar o atendimento entre a associação e a anotação.
              const old = ticket;
              if (this.followup && old.ixc_os_id) {
                const row = await this.remoteOs(old);
                if (osState(row) === 'closed') await this.followup.observe(old, row, true);
              }
              await this.db.ispRadioTicket.update({ where: { id: old.id }, data: { active_key: null, closed_at: new Date() } });
              const next = await this.structureTicket(uispId, old.ixc_id, old.structure_id, old.site_id, incident.device_id);
              await this.db.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id },
                data: { ticket_id: next.id, previous_up_at: null } });
              ticket = await this.ensureRemote(next, incident, config.ticket_assunto_id, config.os_setor_id, config.filial_id, null);
              if (!await this.deliver(ticket, incident, 'DOWN', null))
                throw new Error('Novo atendimento encerrado antes de registrar a queda.');
            }
            await this.db.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id },
              data: { down_delivered_at: new Date(), message_normalized_at: new Date(), line_formatted_at: new Date(),
                diagnostic_wording_at: new Date(), diagnostic_layout_at: new Date() } });
          } else if (incident.status === 'OPEN' && ticket.ixc_os_id) {
            // Reescreve somente trechos antigos reconhecidos, sem alterar notas da equipe.
            await this.deliver(ticket, incident, 'DOWN', occurrence.previous_up_at, true);
          }
          if (incident.resolved_at && !occurrence.up_delivered_at && !occurrence.up_skipped) {
            const delivered = await this.deliver(ticket, incident, 'UP', occurrence.previous_up_at);
            await this.db.ispRadioTicketOccurrence.update({ where: { incident_id: incident.id },
              data: delivered ? { up_delivered_at: new Date() } : { up_skipped: true } });
          }
        } catch (error) {
          if (error instanceof MissingIxcOsError) {
            await this.forgetMissingOs(error.ticket);
            continue;
          }
          blocked.add(incident.device_id);
          if (errors.length < 8) errors.push(incident.device_name + ': ' + (error instanceof Error ? error.message : 'Falha no IXC.'));
        }
      }
      await this.processHealth(uispId, { ixc_id: config.ixc_id, filial_id: config.filial_id,
        ticket_assunto_id: config.ticket_assunto_id, os_setor_id: config.os_setor_id,
        os_enabled_at: config.os_enabled_at }, token, errors);
      await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, ticket_lease_token: token },
        data: { ticket_last_run_at: new Date(), ticket_last_error: errors.length ? errors.join(' | ').slice(0, 700) : null } });
    } finally {
      await this.db.ispStructureSyncConfig.updateMany({ where: { uisp_id: uispId, ticket_lease_token: token },
        data: { ticket_lease_token: null, ticket_lease_until: null } });
    }
  }
}
