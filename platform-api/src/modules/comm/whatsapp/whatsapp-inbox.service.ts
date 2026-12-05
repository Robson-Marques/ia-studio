// Inbox de conversas: listagem com escopo de visibilidade (abas Minhas /
// Não atribuídas / Minha Equipe / Todas), mensagens, envio (reply gate +
// janela de 24h + orchestrator) e proxy de mídia do provider.
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { CommChatStatus, CommMessageDirection, Connection, Prisma, WhatsappChat, WhatsappMessage } from '@prisma/client';
import { WhatsappChatsRepository } from './whatsapp-chats.repository';
import { WhatsappMediaStoreService } from './whatsapp-media-store.service';
import { WhatsappOrchestratorService } from './whatsapp-orchestrator.service';
import {
  WHATSAPP_OFFICIAL_PROVIDER_KEY,
  WHATSAPP_WAHA_PROVIDER_KEY,
  isWhatsappProvider,
  usesOfficialWhatsappWindow,
} from '../../../shared/integration/whatsapp-provider.constants';
import { ChatScopeResolver, AttendanceScope } from '../attendance/chat-scope.resolver';
import { ReplyGateService } from '../attendance/reply-gate.service';
import { AttendanceRepository } from '../attendance/attendance.repository';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { AuthenticatedUser } from '../../../shared/auth/auth.types';
import { NivooCentralError } from '../../../shared/integration/nivoo-whatsapp.client';
import { encodeWahaMediaRef, wahaChatIdFromMessageId } from '../../../shared/integration/waha.client';
import { RichMessage, WindowState, computeWindowState } from '../../../shared/integration/whatsapp.types';
import { SendChatMessageDto } from '../dto/send-chat-message.dto';
import { NivooConnectionsService } from './nivoo-connections.service';

export type MediaKind = 'image' | 'audio' | 'video' | 'document';

const MEDIA_LIMITS: Record<MediaKind, number> = {
  image: 5 * 1024 * 1024,
  audio: 16 * 1024 * 1024,
  video: 16 * 1024 * 1024,
  document: 100 * 1024 * 1024,
};

export interface UploadMediaArgs {
  kind: MediaKind;
  data: Buffer;
  mimeType: string;
  filename: string;
  caption?: string;
  voice?: boolean;
  confirmTakeover?: boolean;
}

export type ChatTab = 'mine' | 'unassigned' | 'ia' | 'team' | 'all';

export interface ChatView extends WhatsappChat {
  current_handler_name?: string | null;
}

export interface ListChatsArgs {
  user: AuthenticatedUser;
  tab?: ChatTab;
  status?: CommChatStatus;
  connectionId?: string;
  search?: string;
  take?: number;
  skip?: number;
}

@Injectable()
export class WhatsappInboxService {
  private readonly logger = new Logger(WhatsappInboxService.name);

  constructor(
    private readonly chats: WhatsappChatsRepository,
    private readonly orchestrator: WhatsappOrchestratorService,
    private readonly scopeResolver: ChatScopeResolver,
    private readonly replyGate: ReplyGateService,
    private readonly attendance: AttendanceRepository,
    private readonly connections: ConnectionsService,
    private readonly connectionsRepository: ConnectionsRepository,
    private readonly nivoo: NivooConnectionsService,
    private readonly mediaStore: WhatsappMediaStoreService,
  ) {}

  // ─── Escopo (a UI monta as abas a partir daqui) ─────

  resolveScope(user: AuthenticatedUser): Promise<AttendanceScope> {
    return this.scopeResolver.resolve(user);
  }

  // ─── Listagem ───────────────────────────────────────

  async listChats(args: ListChatsArgs): Promise<{ items: ChatView[]; total: number }> {
    const scope = await this.scopeResolver.resolve(args.user);
    const tab = args.tab ?? 'mine';

    // Recorte da aba escolhida + recorte de visibilidade das perms.
    const combined = this.buildTabVisibilityWhere(scope, tab);

    const { items, total } = await this.chats.listChats({
      status: args.status,
      connectionId: args.connectionId,
      search: args.search,
      visibilityWhere: combined as never,
      take: args.take,
      skip: args.skip,
    });

    // Enriquecimento: nome de quem atende (lookup batch — sem N+1).
    const handlerIds = Array.from(
      new Set(items.filter((c) => c.current_handler_type === 'USER' && c.current_handler_id).map((c) => c.current_handler_id as string)),
    );
    const names = await this.attendance.userNames(handlerIds);

    // Defesa em leitura: alguns chats antigos ficaram com `contact_name` igual
    // ao `display_name` do próprio business (bug do sync anterior, corrigido na
    // v0.13.1 na gravação). Aqui a gente NÃO devolve esse nome quando ele é
    // literalmente o do business, para a lista não ostentar o nome do business
    // como se fosse cliente. O nome real continua chegando via sync; aqui é só
    // cura visual pro histórico.
    const connectionIds = Array.from(new Set(items.map((c) => c.connection_id).filter((v): v is string => !!v)));
    const businessNameByConn = new Map<string, string>();
    for (const cid of connectionIds) {
      const conn = await this.connectionsRepository.findById(cid).catch(() => null);
      const displayName = typeof (conn?.config as Record<string, unknown> | null)?.['display_name'] === 'string'
        ? ((conn?.config as Record<string, unknown>)['display_name'] as string).trim().toLowerCase()
        : '';
      if (displayName) businessNameByConn.set(cid, displayName);
    }

    const views: ChatView[] = items.map((c) => {
      const biz = businessNameByConn.get(c.connection_id) ?? '';
      const cleanedContactName = c.contact_name && biz && c.contact_name.trim().toLowerCase() === biz
        ? null
        : c.contact_name;
      return {
        ...c,
        contact_name: cleanedContactName,
        current_handler_name:
          c.current_handler_type === 'USER' && c.current_handler_id
            ? (names.get(c.current_handler_id) ?? null)
            : c.current_handler_type === 'BOT'
              ? 'IA'
              : null,
      };
    });
    return { items: views, total };
  }

  /**
   * Compoe o WHERE de uma aba (recorte da aba + visibilidade do escopo) — a
   * MESMA logica usada pela listagem, reaproveitada aqui pra contagem.
   */
  private buildTabVisibilityWhere(scope: AttendanceScope, tab: ChatTab): Prisma.WhatsappChatWhereInput | undefined {
    let tabWhere: Prisma.WhatsappChatWhereInput | undefined;
    if (tab === 'mine') {
      tabWhere = { current_handler_type: 'USER', current_handler_id: scope.userId };
    } else if (tab === 'unassigned') {
      // "Aguardando" = ninguém atendendo (nem humano nem IA) → fila do humano.
      tabWhere = { current_handler_id: null };
    } else if (tab === 'ia') {
      // Conversas que a IA está conduzindo — separadas pra não confundir a fila.
      tabWhere = { current_handler_type: 'BOT' };
    } else if (tab === 'team') {
      tabWhere = scope.myTeamIds.length ? { team_id: { in: scope.myTeamIds } } : { id: '__none__' };
    }
    const visibilityWhere = this.scopeResolver.buildVisibilityWhere(scope);
    return tabWhere && visibilityWhere
      ? { AND: [tabWhere, visibilityWhere] }
      : (tabWhere ?? visibilityWhere);
  }

  /**
   * Contagem por aba (Minhas / Não atribuídas / Minha Equipe / Todas) sob o
   * escopo de visibilidade do ator — respeita os filtros status/search. Cada
   * contagem usa exatamente o mesmo WHERE que a aba correspondente na listagem.
   */
  async countChatsByScope(
    user: AuthenticatedUser,
    opts: { status?: CommChatStatus; search?: string; connectionId?: string } = {},
  ): Promise<{ mine: number; unassigned: number; ia: number; team: number; all: number }> {
    const scope = await this.scopeResolver.resolve(user);
    const tabs: ChatTab[] = ['mine', 'unassigned', 'ia', 'team', 'all'];
    const [mine, unassigned, ia, team, all] = await Promise.all(
      tabs.map((tab) =>
        this.chats.countChats({
          status: opts.status,
          connectionId: opts.connectionId,
          search: opts.search,
          visibilityWhere: this.buildTabVisibilityWhere(scope, tab) as never,
        }),
      ),
    );
    return { mine, unassigned, ia, team, all };
  }

  async getChat(chatId: string): Promise<ChatView> {
    const chat = await this.chats.findChatById(chatId);
    if (!chat) throw new NotFoundException('Conversa não encontrada.');
    const connection = await this.connectionsRepository.findById(chat.connection_id);
    if (!connection || !isWhatsappProvider(connection.provider_key)) {
      throw new NotFoundException('Conversa não encontrada.');
    }
    if (connection.provider_key === WHATSAPP_OFFICIAL_PROVIDER_KEY) {
      if (!chat.remote_chat_id) throw new NotFoundException('Conversa não encontrada.');
      await this.nivoo.assertCurrentOwner(chat.connection_id);
    }
    let handlerName: string | null = null;
    if (chat.current_handler_type === 'BOT') {
      handlerName = 'IA';
    } else if (chat.current_handler_type === 'USER' && chat.current_handler_id) {
      const names = await this.attendance.userNames([chat.current_handler_id]);
      handlerName = names.get(chat.current_handler_id) ?? null;
    }
    return { ...chat, current_handler_name: handlerName };
  }

  async assertCanView(user: AuthenticatedUser, chatId: string): Promise<void> {
    const scope = await this.scopeResolver.resolve(user);
    const visible = await this.chats.canViewChat(chatId, this.scopeResolver.buildVisibilityWhere(scope));
    if (!visible) throw new NotFoundException('Conversa não encontrada.');
    await this.getChat(chatId);
  }

  /** Vincula o cliente (titular do cadastro) a este WhatsApp — grava o CPF/ref/
   *  nome no chat. Trocável: outro CPF re-vincula. Usado pela tool da IA. */
  async linkCustomer(
    chatId: string,
    data: { document?: string | null; ref?: string | null; name?: string | null },
  ): Promise<WhatsappChat> {
    await this.getChat(chatId);
    return this.chats.updateChat(chatId, {
      linked_customer_document: data.document ?? null,
      linked_customer_ref: data.ref ?? null,
      linked_customer_name: data.name ?? null,
      linked_at: new Date(),
    });
  }

  /** Desvincula o cliente deste WhatsApp (ação do atendente). */
  async unlinkCustomer(chatId: string): Promise<WhatsappChat> {
    await this.getChat(chatId);
    return this.chats.updateChat(chatId, {
      linked_customer_document: null,
      linked_customer_ref: null,
      linked_customer_name: null,
      linked_at: null,
    });
  }

  async listMessages(chatId: string, take = 50, before?: string): Promise<WhatsappMessage[]> {
    await this.getChat(chatId);
    const beforeDate = before ? new Date(before) : undefined;
    const messages = await this.chats.listMessages(chatId, take, beforeDate);
    return messages.reverse(); // ordem cronologica pra UI
  }

  // Último wamid de mensagem RECEBIDA do cliente (ignora as de saída) — usado
  // pelo debounce do assistente pra não se auto-descartar por causa da própria
  // resposta que acabou de enviar. Best-effort.
  async lastIncomingExternalId(chatId: string): Promise<string | null> {
    await this.getChat(chatId);
    const anchor = await this.chats.findLastIncomingAnchor(chatId);
    return anchor?.external_id ?? null;
  }

  async markRead(chatId: string): Promise<WhatsappChat> {
    await this.getChat(chatId);
    // Recibo de leitura no WhatsApp do cliente (tick azul) — sem "digitando"
    // (o atendente só abriu a conversa). Best-effort: nunca quebra a leitura local.
    await this.orchestrator.markReadByChat(chatId, { typing: false }).catch(() => undefined);
    return this.chats.markRead(chatId);
  }

  // Dispara "digitando…" no WhatsApp do cliente enquanto o atendente escreve.
  // A Meta ancora no wamid da última incoming; some ao enviar a resposta ou em
  // ~25s. Best-effort (é UX): devolve {ok} sem lançar.
  async sendTyping(chatId: string): Promise<{ ok: boolean }> {
    await this.getChat(chatId);
    await this.orchestrator.markReadByChat(chatId, { typing: true }).catch(() => undefined);
    return { ok: true };
  }

  // ─── Janela de 24h ──────────────────────────────────

  async windowState(chatId: string): Promise<{ state: WindowState; expires_at: string | null }> {
    const chat = await this.getChat(chatId);
    const connection = await this.connectionsRepository.findById(chat.connection_id);
    if (connection && !usesOfficialWhatsappWindow(connection.provider_key)) {
      return { state: 'within', expires_at: null };
    }
    const state = computeWindowState(chat.last_inbound_at);
    const expiresAt = chat.last_inbound_at
      ? new Date(chat.last_inbound_at.getTime() + 24 * 60 * 60 * 1000).toISOString()
      : null;
    return { state, expires_at: expiresAt };
  }

  // ─── Envio (reply gate + janela + orchestrator) ─────

  async send(
    user: AuthenticatedUser,
    chatId: string,
    dto: SendChatMessageDto,
  ): Promise<{ wamid: string | null; job_id?: string; via: 'text' | 'media' | 'template' }> {
    const chat = await this.getChat(chatId);
    const message = this.buildRichMessage(dto);
    const via: 'text' | 'media' | 'template' =
      message.kind === 'template' ? 'template' : message.kind === 'text' ? 'text' : 'media';
    const result = await this.deliver(user, chat, message, dto.confirm_takeover === true, via === 'template');
    return { wamid: result.wamid, job_id: result.jobId, via };
  }

  /**
   * Upload de arquivo/áudio gravado no aparelho: sobe o binário pelo provider
   * e envia pela MESMA porta do texto/mídia (reply gate + janela de
   * 24h + takeover 409). Nao duplica a logica de envio — reusa deliver().
   */
  async uploadAndSendMedia(
    user: AuthenticatedUser,
    chatId: string,
    args: UploadMediaArgs,
  ): Promise<{ wamid: string | null; job_id?: string; via: 'media' }> {
    const chat = await this.getChat(chatId);
    // Validacao de tamanho por tipo (limites da Cloud API) — erro amigavel.
    const limit = MEDIA_LIMITS[args.kind];
    if (args.data.length > limit) {
      const mb = Math.round(limit / (1024 * 1024));
      throw new BadRequestException(
        `Arquivo muito grande para ${args.kind} — o limite deste canal é ${mb} MB.`,
      );
    }
    if (args.data.length === 0) throw new BadRequestException('Arquivo vazio.');

    // Reply gate + janela ANTES do upload. A janela de 24h é exclusiva da Meta.
    const scope = await this.scopeResolver.resolve(user);
    await this.replyGate.assertCanReply(chat, scope, args.confirmTakeover === true);
    const connection = await this.loadChatConnection(chat);
    if (usesOfficialWhatsappWindow(connection.provider_key) && computeWindowState(chat.last_inbound_at) !== 'within') {
      throw new ConflictException(
        'Janela de 24h expirada — a Meta só aceita template aprovado. Selecione um template para reabrir a conversa.',
      );
    }

    // Sobe o binário e recebe o media_id (caminho separado do execute()).
    const uploaded = await this.connections.uploadMedia(connection.id, {
      data: args.data,
      kind: args.kind,
      mimeType: args.mimeType,
      filename: args.filename,
    });

    const message: RichMessage = {
      kind: args.kind,
      mediaId: uploaded.media_id,
      caption: args.caption,
      filename: args.kind === 'document' ? args.filename : undefined,
      voice: args.kind === 'audio' && args.voice === true,
    };
    // Reaproveita o mesmo envio (ja passou pelo reply gate/janela acima, mas
    // deliver revalida — barato e mantem uma porta unica de envio).
    const result = await this.deliver(user, chat, message, args.confirmTakeover === true, false);
    // O arquivo já está disponível neste request. Não esperar o eco da WAHA
    // nem um segundo download para conservar a mídia enviada pelo painel.
    if (connection.provider_key === WHATSAPP_WAHA_PROVIDER_KEY && result.wamid) {
      try {
        const savedMessage = await this.chats.findMessageByConnectionExternalId(connection.id, result.wamid);
        if (savedMessage) {
          await this.mediaStore.save(savedMessage, args.data, args.mimeType);
        } else {
          this.logger.warn(`Envio WAHA ${result.wamid} sem registro local para persistência imediata.`);
        }
      } catch (error) {
        // A WAHA já confirmou o envio. Falha de storage não deve pedir ao
        // operador para reenviar e acabar duplicando mensagens.
        this.logger.error(`Falha ao preservar mídia enviada WAHA: ${(error as Error).message}`);
      }
    }
    return { wamid: result.wamid, job_id: result.jobId, via: 'media' };
  }

  /**
   * Porta unica de envio manual numa conversa: reply gate (claim/takeover 409)
   * + janela de 24h + envio via conexao + SLA de 1a resposta. text/midia/template
   * passam por aqui — sem duplicar a logica de 24h/takeover.
   */
  private async deliver(
    user: AuthenticatedUser,
    chat: ChatView,
    message: RichMessage,
    confirmTakeover: boolean,
    isTemplate: boolean,
  ): Promise<{ wamid: string | null; jobId?: string }> {
    const scope = await this.scopeResolver.resolve(user);

    // Reply gate: claim implicito / takeover confirmado / 403 / 409.
    await this.replyGate.assertCanReply(chat, scope, confirmTakeover);

    const connection = await this.loadChatConnection(chat);
    // Janela de 24h: regra da Cloud API oficial. WAHA não oferece templates.
    if (!isTemplate && usesOfficialWhatsappWindow(connection.provider_key)) {
      const state = computeWindowState(chat.last_inbound_at);
      if (state !== 'within') {
        throw new ConflictException(
          'Janela de 24h expirada — a Meta só aceita template aprovado. Selecione um template para reabrir a conversa.',
        );
      }
    }

    try {
      const result = await this.orchestrator.sendViaConnection(connection, chat.phone, message, `user:${user.sub}`);
      return { wamid: result.wamid, jobId: result.jobId };
    } catch (err) {
      if (err instanceof NivooCentralError && err.requiresTemplate) {
        // Backstop 131047: nossa janela estava desatualizada.
        throw new ConflictException(
          'A Meta recusou o texto livre (janela de 24h expirada). Use um template aprovado.',
        );
      }
      throw err;
    }
  }

  // ─── Mídia inbound/outbound (proxy do provider) ──────

  async downloadMedia(
    chatId: string,
    mediaId: string,
  ): Promise<{ bytes: Buffer; mime: string }> {
    const chat = await this.getChat(chatId);
    const connection = await this.connectionsRepository.findById(chat.connection_id);
    if (connection?.provider_key === WHATSAPP_WAHA_PROVIDER_KEY) {
      const message = await this.chats.findMessageByChatAndMediaRef(chatId, mediaId);
      if (!message) throw new NotFoundException('Mídia não encontrada nesta conversa.');
      const cached = await this.mediaStore.stored(message);
      if (cached) return cached;
      const history = chat.remote_history && typeof chat.remote_history === 'object' && !Array.isArray(chat.remote_history)
        ? chat.remote_history as Record<string, unknown>
        : {};
      const storedChatId = typeof history['waha_chat_id'] === 'string' ? history['waha_chat_id'] : '';
      // Releases anteriores gravavam a referência antes do eco `message.any`.
      // Para recuperar essas mensagens sem migração de banco, reconstruímos o
      // descritor com o último endereço técnico observado na conversa ou, como
      // fallback, com o chat embutido no id definitivo.
      const canonicalChatId = message.external_id
        ? storedChatId || wahaChatIdFromMessageId(message.external_id) || ''
        : storedChatId;
      const providerMediaId = canonicalChatId && message.external_id
        ? encodeWahaMediaRef(canonicalChatId, message.external_id)
        : mediaId;
      let result: { base64?: string; mime?: string };
      try {
        result = (await this.connections.execute(connection.id, 'downloadMedia', {
          media_id: providerMediaId,
        })) as { base64?: string; mime?: string };
      } catch (error) {
        if (providerMediaId === mediaId) throw error;
        this.logger.warn(
          `Referência WAHA reconstruída falhou para a mensagem ${message.id}; tentando o descritor original: ${(error as Error).message}`,
        );
        result = (await this.connections.execute(connection.id, 'downloadMedia', {
          media_id: mediaId,
        })) as { base64?: string; mime?: string };
      }
      if (!result?.base64) throw new NotFoundException('Mídia não encontrada nesta conversa.');
      const bytes = Buffer.from(result.base64, 'base64');
      const mime = result.mime || 'application/octet-stream';
      await this.mediaStore.save(message, bytes, mime).catch((error) => {
        this.logger.warn(`Não foi possível persistir mídia WAHA ${message.id}: ${(error as Error).message}`);
      });
      return { bytes, mime };
    }
    const message = await this.chats.findCentralMessageInChat(chatId, mediaId);
    if (!message?.remote_message_id || !chat.remote_chat_id) throw new NotFoundException('Mídia não encontrada nesta conversa.');
    const cached = await this.mediaStore.stored(message);
    if (cached) return cached;
    if (message.media_state === 'UNAVAILABLE') {
      throw new ServiceUnavailableException('A Central ainda não disponibilizou este arquivo.');
    }
    // Leitura continua possível após a desconexão oficial. O proxy entrega
    // bytes ao navegador sem serializar arquivos grandes como JSON/base64.
    const downloaded = await (await this.nivoo.client()).downloadMedia(chat.remote_chat_id, message.remote_message_id);
    await this.mediaStore.save(message, downloaded.bytes, downloaded.mime).catch((error) => {
      this.logger.warn(`Não foi possível persistir mídia Central ${message.id}: ${(error as Error).message}`);
    });
    return downloaded;
  }

  // ─── Helpers privados ───────────────────────────────

  private buildRichMessage(dto: SendChatMessageDto): RichMessage {
    if (dto.template?.name) {
      return {
        kind: 'template',
        name: dto.template.name,
        language: dto.template.language ?? 'pt_BR',
        variables: dto.template.variables,
      };
    }
    if (dto.media?.url) {
      return {
        kind: dto.media.kind,
        url: dto.media.url,
        caption: dto.media.caption,
        filename: dto.media.filename,
      };
    }
    const text = (dto.text ?? '').trim();
    if (!text) throw new BadRequestException('Informe o texto, a mídia ou o template da mensagem.');
    return { kind: 'text', body: text };
  }

  private async loadChatConnection(chat: WhatsappChat): Promise<Connection> {
    const connection = await this.connectionsRepository.findById(chat.connection_id);
    if (!connection || !isWhatsappProvider(connection.provider_key)) {
      throw new NotFoundException('Conexão da conversa não encontrada.');
    }
    if (connection.status !== 'ACTIVE') {
      throw new ConflictException('A conexão WhatsApp desta conversa não está ativa. Verifique em WhatsApp → Números.');
    }
    return connection;
  }
}
