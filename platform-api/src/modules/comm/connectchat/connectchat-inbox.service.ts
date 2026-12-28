import { randomUUID } from 'crypto';
import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../../../shared/auth/auth.types';
import { ConnectchatConversation, ConnectchatMention, ConnectchatMessage } from '../../../shared/integration/connectchat.client';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ConnectchatAttendanceService } from './connectchat-attendance.service';
import { renderConnectchatTranscript } from './connectchat-transcript-pdf';
import { splitMessageActions } from '../../../shared/integration/message-actions';

@Injectable()
export class ConnectchatInboxService {
  constructor(
    private readonly connectionsRepository: ConnectionsRepository,
    private readonly connections: ConnectionsService,
    private readonly prisma: PrismaService,
    private readonly attendance: ConnectchatAttendanceService,
  ) {}

  private async connectionId(): Promise<string> {
    const [connection] = await this.connectionsRepository.findAll({ providerKey: 'connectchat', status: 'ACTIVE' });
    if (!connection) {
      throw new ConflictException('ConnectChat não está configurado ou ativo. Crie e teste a conexão em Integrações → Conexões.');
    }
    return connection.id;
  }

  private async execute(operation: string, params: Record<string, unknown> = {}) {
    return this.connections.execute(await this.connectionId(), operation, params);
  }

  private async conversation(conversationId: string): Promise<ConnectchatConversation> {
    const conversations = await this.execute('listConversations') as ConnectchatConversation[];
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation?.globalIdentityId) {
      throw new BadRequestException('A conversa não está disponível para vínculo de cliente.');
    }
    return conversation;
  }

  private async activeIxcConnection() {
    const connections = await this.connectionsRepository.findAll({ providerKey: 'ixc', status: 'ACTIVE' });
    if (connections.length !== 1) {
      throw new ConflictException('É necessário haver exatamente uma conexão IXC ativa para vincular o cliente pelo atendimento.');
    }
    return connections[0];
  }

  private actor(user: AuthenticatedUser): string {
    return `ystudio:user:${user.sub}`;
  }

  async health() {
    return this.connections.test(await this.connectionId());
  }

  /** Leitura interna, sem enriquecimento/mutação de contatos, para o condutor IA. */
  async listRawConversations(): Promise<ConnectchatConversation[]> {
    return this.execute('listConversations') as Promise<ConnectchatConversation[]>;
  }

  /** Envio do agente pela identidade técnica da conexão, idempotente por
   * clientMessageId. Não se faz passar por um usuário humano. */
  async sendAgentMessage(conversationId: string, body: string, clientMessageId: string) {
    if (!body.trim()) throw new BadRequestException('A IA não gerou texto para enviar.');
    const parts = splitMessageActions({ kind: 'text', body: body.trim() });
    let result: unknown;
    for (const [index, part] of parts.entries()) {
      if (part.kind !== 'text' && part.kind !== 'cta_url') continue;
      result = await this.execute('sendMessage', {
        conversationId,
        body: part.body,
        clientMessageId: parts.length === 1 ? clientMessageId : `${clientMessageId}-${index}`,
        ...(part.kind === 'cta_url' ? { actions: [{ label: part.cta.text, url: part.cta.url }] } : {}),
      });
    }
    return result;
  }

  async closeConversation(conversationId: string, actorRef = 'Nete:suporte-n2') {
    const connectionId = await this.connectionId();
    return this.connections.execute(connectionId, 'closeConversation', {
      conversationId,
      actorRef,
    });
  }

  async listConversations(user: AuthenticatedUser) {
    const conversations = await this.execute('listConversations') as ConnectchatConversation[];
    const presented = await Promise.all(conversations.map((conversation) => this.presentConversation(conversation)));
    // Anexa o estado de atendimento (status/equipe/fila/atendente) de cada conversa,
    // lido da nossa tabela. Sem linha → padrão (aberta, conduzida pela IA). É o que
    // o inbox unificado usa para filtrar (Minhas/Aguardando/IA/Todas) e agir.
    const states = await this.attendance.statesByConversationIds(presented.map((c) => c.id));
    const prefix = `comm.connectchat.viewed.${user.sub}.`;
    const views = await this.prisma.systemSetting.findMany({ where: { key: { startsWith: prefix } }, select: { key: true, value: true } });
    const read = new Map(views.map((item) => [item.key.slice(prefix.length), typeof item.value === 'string' && /^\d+$/.test(item.value) ? item.value : '0']));
    return presented.map((conversation) => ({
      ...conversation,
      lastReadSequence: read.get(conversation.id) ?? '0',
      unread: BigInt(conversation.lastCustomerSequence ?? '0') > BigInt(read.get(conversation.id) ?? '0'),
      lastActivityAt: [conversation.lastMessageAt, states.get(conversation.id)?.updated_at, conversation.createdAt]
        .filter((date): date is string | Date => Boolean(date)).map((date) => new Date(date).getTime())
        .filter(Number.isFinite).reduce((max, time) => Math.max(max, time), 0),
      attendance: states.get(conversation.id) ?? {
        attendance_status: 'OPEN',
        team_id: null,
        queue_id: null,
        current_handler_type: null,
        current_handler_id: null,
      },
    }));
  }

  /** Cursor local por operador. Avança atomicamente e nunca retrocede entre abas. */
  async markViewed(user: AuthenticatedUser, conversationId: string, sequence: string) {
    if (!/^\d{1,20}$/.test(sequence)) throw new BadRequestException('Sequência inválida.');
    const conversations = await this.listRawConversations();
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation || !/^\d+$/.test(conversation.lastSequence) || BigInt(sequence) > BigInt(conversation.lastSequence)) {
      throw new BadRequestException('Sequência indisponível nesta conversa.');
    }
    const key = `comm.connectchat.viewed.${user.sub}.${conversationId}`;
    await this.prisma.$executeRaw`
        INSERT INTO "system_settings" ("id", "key", "value", "created_at", "updated_at")
      VALUES (${randomUUID()}, ${key}, to_jsonb(${sequence}::text), NOW(), NOW())
        ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updated_at" = NOW()
      WHERE ("system_settings"."value" #>> '{}')::numeric < (${sequence}::text)::numeric
    `;
    return { sequence };
  }

  private async presentConversation(conversation: ConnectchatConversation) {
    const customerDisplayName = await this.resolveCustomerDisplayName(conversation.customerRef);
    // Consulta de caixa de mensagens é estritamente leitura. Nunca chamar
    // linkContactDirectly para completar o nome visual: isso contornaria o
    // fluxo de prova aprovado pelo próprio assinante.
    const { customerRef: _customerRef, globalIdentityId: _globalIdentityId, ...safeConversation } = conversation;
    return { ...safeConversation, customerLinked: Boolean(conversation.customerRef && conversation.businessContact?.linkStatus === 'ACTIVE'),
      ...(customerDisplayName ? { customerDisplayName } : {}) };
  }

  /**
   * customerRef é opaco para o ConnectChat. Nesta vertente, o IA Studio emite
   * `ixc:<connection-id>:<customer-id>` e só ele pode interpretá-lo.
   */
  async getLinkedCustomerName(conversation: ConnectchatConversation): Promise<string | null> {
    return this.resolveCustomerDisplayName(conversation.customerRef);
  }

  /** Resolve nome + documento (CPF/CNPJ) do titular vinculado, para o condutor
   *  da IA entregar a identidade ao agente sem pedir o CPF de novo ao cliente. */
  async resolveLinkedCustomer(conversation: ConnectchatConversation): Promise<{ name: string; document: string | null } | null> {
    const customerRef = conversation.customerRef;
    if (!customerRef) return null;
    const match = /^ixc:([0-9a-f-]{36}):([1-9]\d*)$/i.exec(customerRef);
    if (!match) return null;
    const [, connectionId, customerId] = match;
    const connection = await this.connections.findById(connectionId).catch(() => null);
    if (!connection || connection.provider_key !== 'ixc' || connection.status !== 'ACTIVE') return null;
    try {
      const result = await this.connections.execute(connection.id, 'cliente.identificacao', { customerId }) as {
        data?: Array<{ name?: unknown; document?: unknown }>;
      };
      const row = result.data?.[0];
      const name = typeof row?.name === 'string' && row.name.trim() ? row.name.trim() : null;
      if (!name) return null;
      const document = typeof row?.document === 'string' && row.document.trim() ? row.document.trim() : null;
      return { name, document };
    } catch {
      return null;
    }
  }

  private async resolveCustomerDisplayName(customerRef: string | null): Promise<string | null> {
    if (!customerRef) return null;
    const match = /^ixc:([0-9a-f-]{36}):([1-9]\d*)$/i.exec(customerRef);
    if (!match) return null;
    const [, connectionId, customerId] = match;
    const connection = await this.connections.findById(connectionId).catch(() => null);
    if (!connection || connection.provider_key !== 'ixc' || connection.status !== 'ACTIVE') return null;

    try {
      const result = await this.connections.execute(connection.id, 'cliente.identificacao', { customerId }) as {
        data?: Array<{ name?: unknown }>;
      };
      const name = result.data?.[0]?.name;
      return typeof name === 'string' && name.trim() ? name.trim() : null;
    } catch {
      // A falha já é registrada pelo Integration Manager. A caixa segue legível
      // com @ID, sem transformar a indisponibilidade do ERP em perda do chat.
      return null;
    }
  }

  /**
   * Leitura para SIMULAÇÃO da IA. Não marca mensagens como lidas, não envia
   * mensagens e não altera o vínculo. A identidade é considerada confirmada
   * apenas quando a própria Central mantém vínculo ACTIVE + CUSTOMER.
   */
  async contextForAgentPreview(conversationId: string): Promise<{
    conversation: ConnectchatConversation;
    messages: ConnectchatMessage[];
    verified: boolean;
  }> {
    const conversations = await this.execute('listConversations') as ConnectchatConversation[];
    const conversation = conversations.find((row) => row.id === conversationId);
    if (!conversation) throw new BadRequestException('Conversa não encontrada no ConnectChat.');
    // O ConnectChat usa cursor crescente. Ler desde 0 retornaria o começo da
    // conversa longa; o teste precisa do contexto mais recente.
    const lastSequence = typeof conversation.lastSequence === 'string'
      && /^\d+$/.test(conversation.lastSequence)
      ? BigInt(conversation.lastSequence) : 0n;
    const after = lastSequence > 100n ? (lastSequence - 100n).toString() : '0';
    const messages = await this.getMessages(conversationId, after, 100) as ConnectchatMessage[];
    const verified = conversation.businessContact?.status === 'CUSTOMER'
      && conversation.businessContact?.linkStatus === 'ACTIVE'
      && typeof conversation.customerRef === 'string'
      && /^ixc:[0-9a-f-]{36}:[1-9]\d*$/i.test(conversation.customerRef);
    return { conversation, messages, verified };
  }

  async getMessages(conversationId: string, afterSequence?: string, limit?: number): Promise<ConnectchatMessage[]> {
    if (afterSequence !== undefined && !/^\d+$/.test(afterSequence)) {
      throw new BadRequestException('A sequência de mensagens é inválida.');
    }
    const safeLimit = Number.isInteger(limit) && limit! >= 1 && limit! <= 100 ? limit! : 50;
    // O corte é LOCAL ao IA Studio: evita reexibir mensagens anteriores
    // ao reset, sem enviar nenhum DELETE para o ConnectChat de origem.
    const reset = await this.prisma.systemSetting.findUnique({
      where: { key: `ai.connectchat.reset_boundary.${conversationId}` },
    });
    const boundaryData = reset?.value && typeof reset.value === 'object' && !Array.isArray(reset.value)
      ? reset.value as Record<string, unknown> : {};
    const boundary = typeof boundaryData['sequence'] === 'string'
      && /^\d+$/.test(boundaryData['sequence'])
      ? BigInt(boundaryData['sequence'] as string) : 0n;
    const requested = BigInt(afterSequence ?? '0');
    const effectiveAfter = (requested > boundary ? requested : boundary).toString();
    const messages = await this.execute('getMessages', {
      conversationId, afterSequence: effectiveAfter, limit: safeLimit,
    }) as ConnectchatMessage[];
    return messages.filter((m) => /^\d+$/.test(m.serverSequence)
      && BigInt(m.serverSequence) > boundary);
  }

  /** Exporta a origem completa até a sequência existente no início da exportação. */
  async exportTranscript(conversationId: string): Promise<Buffer> {
    const conversations = await this.listRawConversations();
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation || !/^\d+$/.test(conversation.lastSequence)) {
      throw new BadRequestException('Conversa indisponível para exportação.');
    }
    const end = BigInt(conversation.lastSequence);
    let after = 0n;
    const messages: ConnectchatMessage[] = [];
    while (after < end) {
      const page = await this.execute('getMessages', { conversationId, afterSequence: after.toString(), limit: 100 }) as ConnectchatMessage[];
      const valid = page.filter((item) => /^\d+$/.test(item.serverSequence) && BigInt(item.serverSequence) > after && BigInt(item.serverSequence) <= end);
      if (!valid.length) throw new ConflictException('O histórico retornado está incompleto. A exportação foi interrompida.');
      messages.push(...valid);
      after = valid.reduce((max, item) => BigInt(item.serverSequence) > max ? BigInt(item.serverSequence) : max, after);
    }
    const name = await this.getLinkedCustomerName(conversation) || conversation.businessContact?.displayName || conversationId;
    return renderConnectchatTranscript(name, messages);
  }

  getTyping(conversationId: string) {
    return this.execute('getTyping', { conversationId });
  }

  send(user: AuthenticatedUser, input: {
    conversationId: string;
    body: string;
    clientMessageId: string;
    replyToMessageId?: string;
    mentions?: ConnectchatMention[];
  }) {
    if (!input.body.trim()) throw new BadRequestException('Escreva a mensagem antes de enviar.');
    return this.execute('sendMessage', { ...input, body: input.body.trim(), actorRef: this.actor(user) });
  }

  async sendAttachment(user: AuthenticatedUser, input: {
    conversationId: string;
    clientMessageId: string;
    attachmentKind: 'IMAGE' | 'DOCUMENT' | 'AUDIO' | 'VIDEO';
    data: Buffer;
    filename: string;
    mimeType: string;
  }) {
    if (!input.data.length) throw new BadRequestException('Selecione um arquivo para enviar.');
    if (input.data.length > 100 * 1024 * 1024) throw new BadRequestException('O arquivo pode ter no máximo 100 MB.');
    return this.execute('sendAttachment', { ...input, actorRef: this.actor(user) });
  }

  // Enviar mídia por endereço público — o servidor baixa a URL e reaproveita o
  // caminho do anexo (igual ao modal do WhatsApp, mas aqui quem busca é o nosso
  // backend, pois o ConnectChat só aceita texto e arquivo). Degradação graciosa:
  // qualquer falha vira erro claro, nunca um botão morto.
  async sendMediaByUrl(user: AuthenticatedUser, input: {
    conversationId: string;
    kind: 'IMAGE' | 'DOCUMENT' | 'AUDIO' | 'VIDEO';
    url: string;
    caption?: string;
  }) {
    let parsed: URL;
    try { parsed = new URL(input.url); } catch { throw new BadRequestException('O endereço da mídia é inválido.'); }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new BadRequestException('Use um endereço http(s) público.');
    }
    let response: Response;
    try {
      response = await fetch(parsed.toString(), { redirect: 'follow' });
    } catch {
      throw new BadRequestException('Não foi possível baixar a mídia desse endereço.');
    }
    if (!response.ok) throw new BadRequestException(`O endereço respondeu ${response.status}. Confira o link.`);
    const data = Buffer.from(await response.arrayBuffer());
    if (!data.length) throw new BadRequestException('O endereço não retornou nenhum arquivo.');
    if (data.length > 100 * 1024 * 1024) throw new BadRequestException('O arquivo pode ter no máximo 100 MB.');
    const mimeType = (response.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim() || 'application/octet-stream';
    const rawName = decodeURIComponent((parsed.pathname.split('/').pop() || '').trim());
    const filename = rawName || 'arquivo';
    const result = await this.sendAttachment(user, {
      conversationId: input.conversationId,
      clientMessageId: `url-${randomUUID()}`,
      attachmentKind: input.kind,
      data,
      filename,
      mimeType,
    });
    const caption = input.caption?.trim();
    if (caption) {
      await this.send(user, { conversationId: input.conversationId, body: caption, clientMessageId: `cap-${randomUUID()}` });
    }
    return result;
  }

  getAttachment(attachmentId: string) {
    return this.execute('downloadAttachment', { attachmentId });
  }

  edit(user: AuthenticatedUser, messageId: string, body: string) {
    if (!body.trim()) throw new BadRequestException('A mensagem não pode ficar vazia.');
    return this.execute('editMessage', { messageId, body: body.trim(), actorRef: this.actor(user) });
  }

  /** Presença do assistente técnico; não personifica um operador humano. */
  async setAgentTyping(conversationId: string, status: 'started' | 'stopped'): Promise<void> {
    await this.execute('setTyping', { conversationId, status });
  }

  setTyping(user: AuthenticatedUser, conversationId: string, status: 'started' | 'stopped') {
    return this.execute('setTyping', { conversationId, status, actorRef: this.actor(user) });
  }

  markRead(user: AuthenticatedUser, conversationId: string, sequence: string) {
    return this.execute('acknowledgeRead', { conversationId, sequence, actorRef: this.actor(user) });
  }

  markDelivered(user: AuthenticatedUser, conversationId: string, sequence: string) {
    return this.execute('acknowledgeDelivered', { conversationId, sequence, actorRef: this.actor(user) });
  }

  /**
   * Cria pedido de vínculo na identidade REAL da sessão ConnectChat.
   * Não confunde consentimento/CPF com prova de identidade. A aprovação é
   * feita pelo próprio assinante na PWA; este método não conclui vínculo.
   */
  async createAuthenticatedLinkRequest(conversationId: string, customerRef: string, purpose: string, requestKey: string, expectedIdentityId: string) {
    const conversation = await this.conversation(conversationId);
    if (conversation.status !== 'OPEN' || !expectedIdentityId
      || conversation.globalIdentityId !== expectedIdentityId
      || conversation.businessContact?.linkStatus === 'ACTIVE') {
      throw new ConflictException('Identidade ou situação da conversa mudou; pedido não emitido.');
    }
    if (!/^ixc:[0-9a-f-]{36}:[1-9]\d*$/i.test(customerRef)) {
      throw new BadRequestException('Referência do assinante inválida.');
    }
    if (!purpose || purpose.length > 80 || !/^[A-Za-z0-9._:-]+$/.test(purpose)) {
      throw new BadRequestException('Finalidade de vínculo não configurada.');
    }
    return this.execute('createLinkRequest', {
      globalIdentityId: conversation.globalIdentityId,
      purpose,
      customerRef,
      ttlSeconds: 600,
      requestKey,
    });
  }

  /**
   * Apenas conclui pedido APROVADO pelo ConnectChat; o próprio ConnectChat
   * rejeita pedidos pendentes, expirados ou pertencentes a outra identidade.
   */
  async completeAuthenticatedLinkRequest(conversationId: string, requestId: string, expectedIdentityId: string) {
    const conversation = await this.conversation(conversationId);
    if (conversation.status !== 'OPEN' || !expectedIdentityId
      || conversation.globalIdentityId !== expectedIdentityId
      || conversation.businessContact?.linkStatus === 'ACTIVE') {
      throw new ConflictException('Identidade ou situação da conversa mudou; vínculo não concluído.');
    }
    if (!/^[A-Za-z0-9_-]{8,120}$/.test(requestId)) throw new BadRequestException('Pedido de vínculo inválido.');
    return this.execute('completeLinkRequest', {
      globalIdentityId: conversation.globalIdentityId,
      requestId,
    });
  }

  /**
   * Associação automática solicitada pelo fluxo Nete depois que o CPF foi
   * informado no chat e retornou um único cliente IXC. Nunca aceita ID do LLM.
   * Este método não altera outros cadastros ou identidade de outras sessões.
   */
  async autoLinkIdentifiedCustomer(
    conversationId: string, expectedIdentityId: string, expectedSequence: string,
    connectionId: string, customerId: string,
  ): Promise<{ linked: boolean; customerName: string | null }> {
    if (!/^[0-9a-f-]{36}$/i.test(connectionId) || !/^[1-9]\d*$/.test(customerId)) {
      throw new BadRequestException('Cadastro inválido para associação.');
    }
    const conversations = await this.listRawConversations();
    const conversation = conversations.find((item) => item.id === conversationId);
    if (!conversation || conversation.status !== 'OPEN'
      || !expectedIdentityId || conversation.globalIdentityId !== expectedIdentityId
      || conversation.lastSequence !== expectedSequence) {
      throw new ConflictException('A identidade ou conversa mudou durante a identificação.');
    }
    const ixc = await this.connections.findById(connectionId);
    if (!ixc || ixc.provider_key !== 'ixc' || ixc.status !== 'ACTIVE' || !ixc.is_active) {
      throw new ConflictException('Conexão IXC indisponível para associação.');
    }
    const identification = await this.connections.execute(connectionId, 'cliente.identificacao', { customerId }) as {
      data?: Array<{ name?: unknown }>;
    };
    const name = identification.data?.[0]?.name;
    const customerName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : null;
    if (!customerName) throw new ConflictException('Nome do cadastro não confirmado pelo IXC.');
    const customerRef = `ixc:${connectionId}:${customerId}`;
    if (conversation.customerRef === customerRef && conversation.businessContact?.linkStatus === 'ACTIVE') {
      return { linked: true, customerName };
    }
    await this.execute('linkContactDirectly', {
      globalIdentityId: expectedIdentityId,
      customerRef,
      customerDisplayName: customerName,
      actorRef: 'ystudio:nete:automatic-identification',
    });
    return { linked: true, customerName };
  }

  async requestCustomerLink(user: AuthenticatedUser, conversationId: string, customerId: string) {
    const [conversation, ixc] = await Promise.all([
      this.conversation(conversationId),
      this.activeIxcConnection(),
    ]);
    const identification = await this.connections.execute(ixc.id, 'cliente.identificacao', { customerId }) as {
      data?: Array<{ name?: unknown }>;
    };
    const customerName = identification.data?.[0]?.name;
    if (typeof customerName !== 'string' || !customerName.trim()) {
      throw new BadRequestException('Não foi encontrado um cliente IXC ativo para esse código.');
    }
    await this.execute('linkContactDirectly', {
      globalIdentityId: conversation.globalIdentityId,
      customerRef: `ixc:${ixc.id}:${customerId}`,
      customerDisplayName: customerName.trim(),
      actorRef: this.actor(user),
    });
    return {
      customerName: customerName.trim(),
    };
  }

  async unlinkCustomer(user: AuthenticatedUser, conversationId: string) {
    const conversation = await this.conversation(conversationId);
    await this.execute('disconnectContactDirectly', {
      globalIdentityId: conversation.globalIdentityId,
      actorRef: this.actor(user),
    });
    const lastSequence = /^\d+$/.test(conversation.lastSequence)
      ? BigInt(conversation.lastSequence) : 0n;
    const customerBoundary = (lastSequence + 1n).toString();
    const settingNames = [
      'pending_identity', 'document_attempts', 'identification_requested',
      'technology_requested', 'contract_requested', 'selected_contract', 'selected_access',
      'greeting', 'human_handoff',
    ];
    await this.prisma.$transaction(async (tx) => {
      await tx.systemSetting.deleteMany({
        where: { key: { in: settingNames.map((name) => `ai.connectchat.${name}.${conversationId}`) } },
      });
      await tx.systemSetting.deleteMany({
        where: { key: { startsWith: `ai.connectchat.session_os.${conversationId}.` } },
      });
      await tx.systemSetting.deleteMany({
        where: { key: `ai.connectchat.os_attempt.${conversationId}` },
      });
      await tx.systemSetting.upsert({
        where: { key: `ai.connectchat.recognition.${conversationId}` },
        create: {
          key: `ai.connectchat.recognition.${conversationId}`,
          value: {
            asked: false, confirmed: false, awaitingOther: false,
            customerStartSequence: customerBoundary,
            scopeId: randomUUID(), manualUnlink: true,
          },
        },
        update: {
          value: {
            asked: false, confirmed: false, awaitingOther: false,
            customerStartSequence: customerBoundary,
            scopeId: randomUUID(), manualUnlink: true,
          },
        },
      });

      const activeCases = await tx.aiTechnicalCase.findMany({
        where: {
          conversation_id: conversationId,
          status: { in: ['INVESTIGATING', 'WAITING_CUSTOMER', 'WAITING_TELEMETRY', 'TESTING'] },
        },
        select: { id: true },
      });
      const caseIds = activeCases.map((item) => item.id);
      if (caseIds.length > 0) {
        await tx.aiDiagnosticExperiment.updateMany({
          where: {
            case_id: { in: caseIds },
            status: { in: ['WAITING_CUSTOMER_OFF', 'WAITING_TELEMETRY_OFF', 'WAITING_CUSTOMER_ON', 'WAITING_TELEMETRY_ON', 'WAITING_CUSTOMER_VALIDATION'] },
          },
          data: { status: 'CANCELLED', completed_at: new Date(), result: 'Cliente desvinculado manualmente.' },
        });
        await tx.aiTechnicalCase.updateMany({
          where: { id: { in: caseIds } },
          data: {
            status: 'CANCELLED', next_recommended_action: null,
            resolution_summary: 'Cadastro desvinculado manualmente no atendimento.',
          },
        });
      }
    });
    return { unlinked: true, localContextReset: true };
  }

  async completeCustomerLink(user: AuthenticatedUser, conversationId: string, requestId: string) {
    const conversation = await this.conversation(conversationId);
    await this.execute('completeLinkRequest', {
      requestId,
      globalIdentityId: conversation.globalIdentityId,
      actorRef: this.actor(user),
    });
    return { completed: true };
  }
}
