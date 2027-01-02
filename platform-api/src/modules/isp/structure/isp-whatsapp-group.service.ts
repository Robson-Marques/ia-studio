import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ConnectionStatus } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { WHATSAPP_WAHA_PROVIDER_KEY } from '../../../shared/integration/whatsapp-provider.constants';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { stripUnavailableLatency } from './isp-radio-alert.logic';

@Injectable()
export class IspWhatsappGroupService {
  private readonly lastRefresh = new Map<string, number>();
  constructor(private readonly db: PrismaService, private readonly connections: ConnectionsRepository,
    private readonly integration: ConnectionsService) {}

  private async connection(id: string) {
    const c = await this.connections.findById(id);
    if (!c || c.status !== ConnectionStatus.ACTIVE || c.provider_key !== WHATSAPP_WAHA_PROVIDER_KEY)
      throw new BadRequestException('Selecione uma conexão WhatsApp por QR Code ativa.');
    return c;
  }

  async options() {
    const rows = await this.connections.findAll({ providerKey: WHATSAPP_WAHA_PROVIDER_KEY, status: ConnectionStatus.ACTIVE });
    return rows.map(({ id, name }) => ({ id, name }));
  }

  async groups(id: string) {
    await this.connection(id);
    const result = await this.integration.execute(id, 'listGroups', {}) as { groups?: Array<{ id: string; name: string }> };
    if (!Array.isArray(result.groups)) throw new Error('Lista de grupos WhatsApp inválida.');
    return result.groups;
  }

  async refreshGroups(id: string) {
    await this.connection(id);
    const now = Date.now();
    const last = this.lastRefresh.get(id);
    if (last && now - last < 300000)
      throw new BadRequestException('Aguarde cinco minutos entre atualizações de grupos para evitar bloqueio por excesso de consultas.');
    this.lastRefresh.set(id, now);
    const result = await this.integration.execute(id, 'refreshGroups', {}) as { groups?: Array<{ id: string; name: string }> };
    if (!Array.isArray(result.groups)) throw new Error('Lista de grupos WhatsApp inválida.');
    return result.groups;
  }

  async resolveGroup(id: string, input: unknown) {
    await this.connection(id);
    const value = String(input ?? '').trim();
    const code = value.match(/^https:\/\/chat\.whatsapp\.com\/([A-Za-z0-9_-]{10,100})(?:\?[^#]*)?$/i)?.[1];
    if (!code) throw new BadRequestException('Informe o link de convite do grupo WhatsApp.');
    const result = await this.integration.execute(id, 'resolveGroup', { code }) as { group?: { id: string; name: string } };
    if (!result.group || !/^\d+(?:-\d+)?@g\.us$/i.test(result.group.id))
      throw new BadRequestException('WAHA não confirmou o grupo.');
    return result.group;
  }

  async routes(uispId: string) {
    const routes = await this.db.ispWhatsappGroupRoute.findMany({ where: { uisp_id: uispId }, orderBy: { created_at: 'asc' } });
    const select = { id: true, route_id: true, status: true, created_at: true, sent_at: true, error: true, body: true } as const;
    const [recent, uncertain, followupErrors] = await Promise.all([
      this.db.ispWhatsappGroupEvent.findMany({ where: { route: { uisp_id: uispId } },
        orderBy: { created_at: 'desc' }, take: 30, select }),
      this.db.ispWhatsappGroupEvent.findMany({ where: { route: { uisp_id: uispId }, status: 'UNCERTAIN' },
        orderBy: { created_at: 'desc' }, select }),
      this.db.ispRadioOsFollowup.findMany({ where: { connection_id: uispId, last_error: { not: null } },
        select: { ticket_id: true, last_error: true }, take: 20 }),
    ]);
    const events = [...new Map([...recent, ...uncertain].map((e) => [e.id, e])).values()]
      .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
    return { routes, events, followupErrors };
  }

  async add(uispId: string, input: Record<string, unknown>) {
    const uisp = await this.connections.findById(uispId);
    if (!uisp || uisp.provider_key !== 'uisp' || uisp.status !== ConnectionStatus.ACTIVE)
      throw new BadRequestException('Conexão UISP inválida.');
    const whatsapp = String(input.whatsapp_id ?? '');
    const chat = String(input.chat_id ?? '');
    if (!/^\d+(?:-\d+)?@g\.us$/.test(chat)) throw new BadRequestException('Selecione um grupo WhatsApp válido.');
    let group: { id: string; name: string } | undefined;
    if (input.manual === true) {
      await this.connection(whatsapp);
      const name = String(input.group_name ?? '').trim();
      if (!name || name.length > 200) throw new BadRequestException('Informe o nome do grupo.');
      group = { id: chat, name };
    } else {
      group = input.invite ? await this.resolveGroup(whatsapp, input.invite)
        : (await this.groups(whatsapp)).find((g) => g.id === chat);
    }
    if (!group || group.id !== chat) throw new BadRequestException('O grupo não foi encontrado nesta conexão.');
    const existing = await this.db.ispWhatsappGroupRoute.findUnique({ where: {
      uisp_id_whatsapp_id_chat_id: { uisp_id: uispId, whatsapp_id: whatsapp, chat_id: chat } } });
    if (existing) throw new ConflictException('Este grupo já está cadastrado para a conexão UISP.');
    await this.db.ispWhatsappGroupRoute.create({ data: { uisp_id: uispId, whatsapp_id: whatsapp,
      chat_id: chat, group_name: group.name, enabled: true } });
    return this.routes(uispId);
  }

  async toggle(uispId: string, id: string, enabled: unknown) {
    if (typeof enabled !== 'boolean') throw new BadRequestException('Informe enabled.');
    const route = await this.db.ispWhatsappGroupRoute.findFirst({ where: { id, uisp_id: uispId } });
    if (!route) throw new BadRequestException('Grupo não cadastrado.');
    if (route.enabled === enabled) return this.routes(uispId);
    if (enabled) await this.connection(route.whatsapp_id);
    await this.db.$transaction(async (tx) => {
      await tx.ispWhatsappGroupRoute.update({ where: { id }, data: { enabled } });
      await tx.ispWhatsappGroupEvent.updateMany({ where: { route_id: id, status: 'PENDING' }, data: { status: 'CANCELED' } });
      if (enabled) await tx.ispWhatsappSiteState.updateMany({ where: { route_id: id }, data: { state: 'UNKNOWN', down_at: null } });
    });
    return this.routes(uispId);
  }

  async test(uispId: string, id: string, confirmed: unknown) {
    if (confirmed !== true) throw new BadRequestException('Confirme o envio da mensagem de teste.');
    const route = await this.db.ispWhatsappGroupRoute.findFirst({ where: { id, uisp_id: uispId } });
    if (!route) throw new BadRequestException('Grupo não cadastrado.');
    await this.connection(route.whatsapp_id);
    const result = await this.integration.execute(route.whatsapp_id, 'sendText', {
      to: route.chat_id, body: 'Teste de integração dos avisos de rede.',
    }) as { wamid?: string | null };
    // O WAHA pode aceitar o envio sem retornar um ID reconhecível.
    // A entrega ao grupo deve ser conferida no WhatsApp.
    return { accepted: true, messageIdConfirmed: !!result?.wamid };
  }

  async retry(uispId: string, id: string, confirmed: unknown, delivered = false) {
    if (confirmed !== true) throw new BadRequestException('Confirme a verificação no WhatsApp.');
    const result = await this.db.ispWhatsappGroupEvent.updateMany({ where: { id, status: 'UNCERTAIN',
      route: { uisp_id: uispId, ...(!delivered ? { enabled: true } : {}) } }, data: delivered
        ? { status: 'SENT', sent_at: new Date(), error: null }
        : { status: 'PENDING', error: null, started_at: null } });
    if (!result.count) throw new ConflictException('Aviso indisponível para nova tentativa.');
    return this.routes(uispId);
  }

  async process() {
    const stale = new Date(Date.now() - 300000);
    // Avisos de episódios antigos precedem a confirmação da OS e foram
    // substituídos pelos avisos associados à ordem de serviço.
    await this.db.ispWhatsappGroupEvent.updateMany({ where: { status: 'PENDING', site_id: { startsWith: 'episode:' } },
      data: { status: 'CANCELED' } });
    // Resumos antigos por dez ciclos foram substituídos pelo acompanhamento periódico.
    await this.db.ispWhatsappGroupEvent.updateMany({ where: { status: 'PENDING',
      site_id: { startsWith: 'os:' }, body: { contains: 'ciclos recentes de queda e retorno' } },
      data: { status: 'CANCELED' } });
    await this.db.ispWhatsappGroupEvent.updateMany({ where: { status: 'SENDING', started_at: { lt: stale } },
      data: { status: 'UNCERTAIN', error: 'Envio interrompido. Confira o grupo antes de tentar novamente.' } });
    await this.db.ispWhatsappGroupEvent.updateMany({ where: { status: 'PENDING', route: { enabled: false } },
      data: { status: 'CANCELED' } });
    // Versões anteriores marcavam como incerto um HTTP aceito sem ID WAHA.
    // Libera a sequência desses avisos sem reenviá-los.
    await this.db.ispWhatsappGroupEvent.updateMany({ where: { status: 'UNCERTAIN',
      error: 'WhatsApp não confirmou o identificador da mensagem.' },
      data: { status: 'SENT', sent_at: new Date(), error: null } });
    let cursor: string | undefined;
    for (;;) {
      const pending = await this.db.ispWhatsappGroupEvent.findMany({ where: { status: 'PENDING', route: { enabled: true } },
        include: { route: true }, orderBy: [{ created_at: 'asc' }, { id: 'asc' }], take: 200,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
      if (!pending.length) break;
      cursor = pending[pending.length - 1].id;
      for (const event of pending) {
      const prior = await this.db.ispWhatsappGroupEvent.count({ where: { route_id: event.route_id,
        site_id: event.site_id, revision: { lt: event.revision }, status: { in: ['PENDING', 'SENDING', 'UNCERTAIN'] } } });
      if (prior) continue;
      try { await this.connection(event.route.whatsapp_id); }
      catch (error) {
        await this.db.ispWhatsappGroupEvent.updateMany({ where: { id: event.id, status: 'PENDING' },
          data: { error: error instanceof Error ? error.message : 'Conexão WhatsApp indisponível.' } });
        continue;
      }
      const claimed = await this.db.$transaction(async (tx) => {
        const [lock] = await tx.$queryRaw<Array<{ locked: boolean }>>`
          SELECT pg_try_advisory_xact_lock(hashtext(${'isp-whatsapp:' + event.route.whatsapp_id})) AS locked`;
        if (!lock.locked) return false;
        const now = new Date();
        const lease = await tx.ispWhatsappSendLease.findUnique({ where: { whatsapp_id: event.route.whatsapp_id } });
        if (lease && lease.next_send_at > now) return false;
        const sending = await tx.ispWhatsappGroupEvent.count({ where: { status: 'SENDING',
          route: { whatsapp_id: event.route.whatsapp_id } } });
        if (sending) return false;
        const earlier = await tx.ispWhatsappGroupEvent.count({ where: { route_id: event.route_id,
          site_id: event.site_id, revision: { lt: event.revision }, status: { in: ['PENDING', 'SENDING', 'UNCERTAIN'] } } });
        if (earlier) return false;
        const claim = await tx.ispWhatsappGroupEvent.updateMany({ where: { id: event.id, status: 'PENDING',
          route: { enabled: true } }, data: { status: 'SENDING', started_at: now, error: null } });
        if (!claim.count) return false;
        const next_send_at = new Date(now.getTime() + 60000);
        await tx.ispWhatsappSendLease.upsert({ where: { whatsapp_id: event.route.whatsapp_id },
          create: { whatsapp_id: event.route.whatsapp_id, next_send_at }, update: { next_send_at } });
        return true;
      });
      if (!claimed) continue;
      try {
        const result = await this.integration.execute(event.route.whatsapp_id, 'sendText',
          { to: event.route.chat_id, body: stripUnavailableLatency(event.body) }) as { wamid?: string | null };
        if (!result || !Object.prototype.hasOwnProperty.call(result, 'wamid'))
          throw new Error('Resposta de envio WhatsApp inválida.');
        await this.db.ispWhatsappGroupEvent.updateMany({ where: { id: event.id, status: 'SENDING' },
          data: { status: 'SENT', sent_at: new Date(), external_id: result.wamid || null } });
      } catch (error) {
        await this.db.ispWhatsappGroupEvent.updateMany({ where: { id: event.id, status: 'SENDING' },
          data: { status: 'UNCERTAIN', error: (error instanceof Error ? error.message : 'Falha no envio.').slice(0, 500) } });
      }
      }
      if (pending.length < 200) break;
    }
  }
}
