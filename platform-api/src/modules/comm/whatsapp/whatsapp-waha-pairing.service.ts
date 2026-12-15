import { BadRequestException, Injectable, Logger, NotFoundException, OnApplicationBootstrap } from '@nestjs/common';
import { Connection, Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { SecretsService } from '../../integration/secrets/secrets.service';
import { CreateWahaNumberDto } from '../dto/create-waha-number.dto';
import { WHATSAPP_WAHA_PROVIDER_KEY } from '../../../shared/integration/whatsapp-provider.constants';
import { AuditLogService } from '../../../shared/audit/audit-log.service';
import { WhatsappChatsRepository } from './whatsapp-chats.repository';
import {
  WahaApiError, WahaRefs, deleteWahaSession, ensureWahaSession, getWahaContactName, getWahaMe, getWahaPhoneByLid, getWahaQr, getWahaSession,
  isWahaStoreEnabled,
  localWahaRuntime, logoutWahaSession, normalizeWahaChatId, resolveWahaRuntime, wahaChatIdFromMessageId,
  restartWahaSession, startWahaSession,
  stopWahaSession,
} from '../../../shared/integration/waha.client';

@Injectable()
export class WhatsappWahaPairingService implements OnApplicationBootstrap {
  private readonly logger = new Logger(WhatsappWahaPairingService.name);
  constructor(
    private readonly connections: ConnectionsService,
    private readonly repository: ConnectionsRepository,
    private readonly secrets: SecretsService,
    private readonly audit: AuditLogService,
    private readonly chats: WhatsappChatsRepository,
  ) {}

  onApplicationBootstrap(): void {
    // Não segura o listen da API caso o Docker ainda esteja terminando de
    // subir. A reconciliação começa imediatamente e registra falhas por sessão.
    void this.reconcileConnections().catch((error) => {
      this.logger.warn(`Reconciliação WAHA no boot falhou: ${(error as Error).message}`);
    });
  }

  private async reconcileConnections(): Promise<void> {
    const connections = await this.repository.findAll({ providerKey: WHATSAPP_WAHA_PROVIDER_KEY });
    for (const connection of connections) {
      if (connection.status === 'DISABLED' || connection.status === 'MAINTENANCE') continue;
      try {
        const { refs } = await this.refs(connection.id);
        await ensureWahaSession(refs, refs.webhookUrl, refs.webhookSecret);
        await this.reconcileChatIdentities(connection, refs);
      } catch (error) {
        // A API deve subir mesmo se o container estiver temporariamente fora;
        // health/pairing continuará mostrando o diagnóstico operacional.
        this.logger.warn(`WAHA ${connection.id} não pôde ser reconciliada no boot: ${(error as Error).message}`);
      }
    }
  }

  async create(dto: CreateWahaNumberDto, userId: string | null) {
    if (!dto.risk_accepted) {
      throw new BadRequestException('Confirme que entende que a WAHA é uma conexão não oficial.');
    }
    if (!localWahaRuntime()) {
      throw new BadRequestException('O WAHA local ainda não foi provisionado nesta instalação. Reaplique a versão ou contate o administrador do servidor.');
    }
    return this.connections.create({
      provider_key: WHATSAPP_WAHA_PROVIDER_KEY,
      name: dto.name,
      config: {
        runtime: 'local_docker',
        department: dto.department?.trim() || '',
        is_default: dto.is_default ? 'sim' : 'nao',
        allow_automations: dto.allow_automations ? 'sim' : 'nao',
      },
      secrets: {
        webhook_secret: randomBytes(32).toString('hex'),
      },
    }, userId, { allowWhatsappWaha: true });
  }

  async status(id: string) {
    const { connection, refs } = await this.refs(id);
    let session = await getWahaSession(refs);
    if (!session) session = await ensureWahaSession(refs, refs.webhookUrl, refs.webhookSecret);
    const status = session?.status ?? 'STOPPED';
    if (status === 'WORKING') {
      const me = await getWahaMe(refs).catch(() => null);
      if (me) {
        const current = (connection.config ?? {}) as Record<string, unknown>;
        const next = { ...current };
        const phone = String(me.id ?? '').replace(/\D/g, '');
        if (phone) next['phone'] = phone;
        if (me.pushName) next['display_name'] = me.pushName;
        await this.repository.update(connection.id, {
          config: next as Prisma.InputJsonValue,
        });
      }
      await this.connections.test(connection.id).catch(() => null);
      return { status, connected: true, phone: me?.id ?? null, display_name: me?.pushName ?? null, qr: null };
    }
    let qr: string | null = null;
    if (['STARTING', 'SCAN_QR_CODE'].includes(status)) {
      try {
        const value = await getWahaQr(refs);
        qr = value.data.startsWith('data:') ? value.data : `data:${value.mimetype};base64,${value.data}`;
      } catch (error) {
        if (!(error instanceof WahaApiError) || ![404, 409].includes(error.status)) throw error;
      }
    }
    return { status, connected: false, qr };
  }

  async restart(id: string) {
    const { connection, refs } = await this.refs(id);
    await logoutWahaSession(refs).catch(() => null);
    await restartWahaSession(refs).catch(async () => startWahaSession(refs));
    await this.repository.update(connection.id, {
      status: 'PENDING_AUTH', is_active: false, status_detail: 'Aguardando leitura do novo QR Code.',
    });
    await this.audit.record({
      action: 'comm.whatsapp.waha.restart_pairing',
      entityType: 'Connection',
      entityId: connection.id,
      oldValue: { status: connection.status },
      newValue: { status: 'PENDING_AUTH' },
    });
    return { ok: true };
  }

  async recreateWithNowebStore(id: string) {
    const { connection, refs } = await this.refs(id);
    const session = await getWahaSession(refs);
    if (session && isWahaStoreEnabled(session)) return this.status(id);

    // Alterar o Store via PUT numa sessão pareada pode causar perda de dados.
    // A ação é explícita na UI: remove só esta sessão WAHA e cria outra, que
    // exige leitura de QR antes de voltar a receber mensagens.
    if (session) await deleteWahaSession(refs);
    await this.repository.update(connection.id, {
      status: 'PENDING_AUTH',
      is_active: false,
      last_health_ok: null,
      status_detail: 'Store NOWEB habilitado. Leia o novo QR Code para reconectar o WhatsApp.',
    });
    await this.audit.record({
      action: 'comm.whatsapp.waha.enable_store',
      entityType: 'Connection',
      entityId: connection.id,
      oldValue: { status: connection.status, session_found: Boolean(session), store_enabled: false },
      newValue: { status: 'PENDING_AUTH', store_enabled: true, full_sync: true },
    });

    await ensureWahaSession(refs, refs.webhookUrl, refs.webhookSecret);
    return this.status(id);
  }

  async disconnect(id: string) {
    const { connection, refs } = await this.refs(id);
    const session = await getWahaSession(refs);
    if (session) {
      await logoutWahaSession(refs);
      // Algumas engines já ficam STOPPED após o logout. O stop é apenas a
      // garantia de que a sessão não continuará consumindo recursos.
      await stopWahaSession(refs).catch(() => null);
    }
    await this.repository.update(connection.id, {
      status: 'DISABLED', is_active: false, last_health_ok: null,
      status_detail: 'Sessão WAHA desconectada pelo usuário.',
    });
    await this.audit.record({
      action: 'comm.whatsapp.waha.disconnect',
      entityType: 'Connection',
      entityId: connection.id,
      oldValue: { status: connection.status },
      newValue: { status: 'DISABLED' },
    });
    return { status: 'DISCONNECTED' };
  }

  private async reconcileChatIdentities(
    connection: Connection,
    refs: WahaRefs,
  ): Promise<void> {
    const chats = await this.chats.listChatsByConnection(connection.id);
    for (const chat of chats) {
      const history = (chat.remote_history ?? {}) as Record<string, unknown>;
      const anchor = typeof history['waha_chat_id'] === 'string'
        ? null
        : await this.chats.findLastMessageAnchor(chat.id);
      const rawAddress = typeof history['waha_chat_id'] === 'string'
        ? history['waha_chat_id']
        : anchor?.external_id ? wahaChatIdFromMessageId(anchor.external_id) : null;
      if (!rawAddress) continue;
      const chatAddress = normalizeWahaChatId(rawAddress);
      const resolvedPhone = chatAddress.endsWith('@lid')
        ? await getWahaPhoneByLid(refs, chatAddress)
        : chatAddress.replace(/\D/g, '');
      const contactName = chat.contact_name || await getWahaContactName(refs, chatAddress).catch((error) => {
        this.logger.warn(`Nome WAHA indisponível para ${chatAddress}: ${(error as Error).message}`);
        return null;
      });
      await this.chats.reconcileWahaChatIdentity({
        connectionId: connection.id,
        provisionalPhone: chat.phone,
        phone: resolvedPhone || chat.phone,
        contactName,
        remoteHistory: {
          waha_chat_id: chatAddress,
          ...(chatAddress.endsWith('@lid') ? { whatsapp_lid: chatAddress } : {}),
          ...(resolvedPhone ? { resolved_phone: resolvedPhone } : {}),
        } as Prisma.InputJsonValue,
      });
    }
  }

  private async refs(id: string): Promise<{ connection: Connection; refs: WahaRefs & { webhookUrl: string; webhookSecret: string } }> {
    const connection = await this.repository.findById(id);
    if (!connection || connection.provider_key !== WHATSAPP_WAHA_PROVIDER_KEY || !connection.secret_id) {
      throw new NotFoundException('Conexão WAHA não encontrada.');
    }
    const accessor = this.secrets.accessorFor(connection.secret_id);
    const legacyApiKey = (await accessor.get('api_key')) ?? '';
    const webhookSecret = (await accessor.get('webhook_secret')) ?? '';
    const config = (connection.config ?? {}) as Record<string, unknown>;
    const runtime = resolveWahaRuntime(config, legacyApiKey);
    if (!runtime || !webhookSecret) throw new BadRequestException('Conexão WAHA incompleta ou serviço local indisponível.');
    return { connection, refs: { ...runtime, session: `iastudio-${connection.id}`, webhookSecret } };
  }
}
