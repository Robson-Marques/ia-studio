import { createHash } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConnectchatConversation } from '../../../shared/integration/connectchat.client';
import { ConnectchatInboxService } from '../../comm/connectchat/connectchat-inbox.service';
import { SettingsService } from '../../core/settings/settings.service';
@Injectable()
export class ConnectchatAuthenticatedLinkService {
  private readonly logger = new Logger(ConnectchatAuthenticatedLinkService.name);
  constructor(
    private readonly settings: SettingsService,
    private readonly inbox: ConnectchatInboxService,
  ) {}
  /**
   * A Nete inicia o pedido; o ASSINANTE aprova na sessÃ£o da PWA. Nenhum
   * operador, CPF isolado ou resposta de texto pode substituir a prova.
   * `purpose` Ã© parametrizado porque o enum efetivo Ã© da API ConnectChat,
   * nÃ£o devemos adivinhÃ¡-lo no serviÃ§o consumidor.
   */
  async progressAuthenticatedLink(
    conversation: ConnectchatConversation,
    key: string,
    pending: Record<string, unknown>,
  ): Promise<void> {
    // Ativar somente depois de validar que a aprovaÃ§Ã£o da PWA comprova
    // titularidade/representaÃ§Ã£o do cadastro IXC correspondente.
    if (process.env['CONNECTCHAT_AI_LINKING'] !== 'on') return;
    if (!conversation.globalIdentityId || conversation.status !== 'OPEN') return;
    if (conversation.businessContact?.status === 'CUSTOMER' && conversation.businessContact.linkStatus === 'ACTIVE')
      return;
    const customerId = pending.customerId;
    const connectionId = pending.connectionId;
    if (
      typeof customerId !== 'string' ||
      !/^[1-9]\d*$/.test(customerId) ||
      typeof connectionId !== 'string' ||
      !/^[0-9a-f-]{36}$/i.test(connectionId)
    )
      return;
    const now = Date.now();
    if (typeof pending.nextAttemptAt === 'number' && pending.nextAttemptAt > now) return;
    const ref = `ixc:${connectionId}:${customerId}`;
    const existing = typeof pending.requestId === 'string' ? pending.requestId : null;
    if (!existing) {
      // Repetir somente com a MESMA chave idempotente, durante a validade
      // original do pedido. ApÃ³s trÃªs tentativas, encerrar sem vincular.
      const attempts = typeof pending.requestAttempts === 'number' ? pending.requestAttempts : 0;
      const firstAt = typeof pending.requestFirstAttemptAt === 'number' ? pending.requestFirstAttemptAt : now;
      if (attempts >= 3 || now - firstAt >= 600000) return;
      // InstalaÃ§Ãµes podem admitir finalidades diferentes. A configuraÃ§Ã£o Ã©
      // uma decisÃ£o explÃ­cita do operador de instalaÃ§Ã£o, nÃ£o de cada chat.
      const rawPurpose = await this.settings.getValue('ai.connectchat.link_purpose');
      const purpose =
        typeof rawPurpose === 'string'
          ? rawPurpose.trim()
          : rawPurpose && typeof rawPurpose === 'object' && !Array.isArray(rawPurpose)
            ? String((rawPurpose as Record<string, unknown>).value ?? '').trim()
            : '';
      if (!purpose) {
        this.logger.warn(
          'ConnectChat: finalidade ai.connectchat.link_purpose ausente; vÃ­nculo automÃ¡tico nÃ£o iniciado.',
        );
        await this.settings.set(key, { ...pending, nextAttemptAt: now + 300000 });
        return;
      }
      const attemptState = {
        ...pending,
        requestAttempts: attempts + 1,
        requestFirstAttemptAt: firstAt,
        nextAttemptAt: now + 60000,
      };
      // Persistir ANTES da requisiÃ§Ã£o para que outras execuÃ§Ãµes observem
      // o avanÃ§o mesmo quando houver timeout ou erro de transporte.
      await this.settings.set(key, attemptState);
      try {
        const requestKey = createHash('sha256')
          .update(
            `newnet-link:${conversation.id}:${conversation.globalIdentityId}:${ref}:${String(pending.requestedAt ?? '')}`,
          )
          .digest('hex');
        const response = await this.inbox.createAuthenticatedLinkRequest(
          conversation.id,
          ref,
          purpose,
          requestKey,
          conversation.globalIdentityId,
        );
        const value = response && typeof response === 'object' ? (response as Record<string, unknown>) : {};
        const record = (input: unknown): Record<string, unknown> =>
          input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
        const candidates = [
          value.id,
          value.requestId,
          value.linkRequestId,
          record(value.request).id,
          record(value.linkRequest).id,
          record(value.data).id,
          record(record(value.data).request).id,
        ];
        const requestId = candidates.find((id) => typeof id === 'string' && /^[A-Za-z0-9_-]{8,120}$/.test(id)) as
          string | undefined;
        if (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(requestId)) {
          this.logger.warn('ConnectChat: resposta de criaÃ§Ã£o do vÃ­nculo sem ID de pedido reconhecÃ­vel.');
          await this.settings.set(key, { ...attemptState, nextAttemptAt: now + 60000 });
          return;
        }
        await this.settings.set(key, {
          ...attemptState,
          requestId,
          requestIdentity: conversation.globalIdentityId,
          requestCreatedAt: firstAt,
          nextAttemptAt: now + 15000,
        });
        const token = createHash('sha256')
          .update(`newnet-link-request:${conversation.id}:${requestId}`)
          .digest('hex')
          .slice(0, 32);
        await this.inbox.sendAgentMessage(
          conversation.id,
          'Enviei um pedido de confirmacao de vinculo. Confirme na sua area de acesso para seguirmos.',
          `newnet-link-request-${token}`,
        );
      } catch (error) {
        this.logger.warn(`ConnectChat vÃ­nculo: ${(error as Error).message}`);
        await this.settings.set(key, { ...attemptState, nextAttemptAt: now + 60000 });
      }
      return;
    }
    // Pedido jÃ¡ consumido com sucesso: observar a mudanÃ§a de estado no
    // ConnectChat, sem fazer POST de conclusÃ£o a cada minuto.
    if (typeof pending.completedAt === 'number') return;
    // NUNCA concluir pedido emitido para outra identidade ou outro cliente.
    if (pending.requestIdentity !== conversation.globalIdentityId) return;
    if (!/^[A-Za-z0-9_-]{8,120}$/.test(existing)) return;
    const createdAt = typeof pending.requestCreatedAt === 'number' ? pending.requestCreatedAt : 0;
    if (!createdAt || now - createdAt > 600000) {
      // A expiraÃ§Ã£o exige NOVA autorizaÃ§Ã£o. NÃ£o reutilizar um pedido antigo
      // mesmo que a API tenha devolvido o mesmo identificador apÃ³s retry.
      await this.settings.set(key, {
        ...pending,
        requestId: null,
        consent: null,
        nextAttemptAt: null,
        expired: true,
      });
      return;
    }
    try {
      await this.inbox.completeAuthenticatedLinkRequest(conversation.id, existing, conversation.globalIdentityId);
      await this.settings.set(key, { ...pending, completedAt: now, nextAttemptAt: now + 60000 });
      // O estado autenticado ACTIVE/CUSTOMER Ã© verificado no prÃ³ximo poll.
    } catch {
      // Pedido ainda nÃ£o aprovado, expirado ou indisponÃ­vel.
      // NÃ£o forÃ§ar, nÃ£o tentar vÃ­nculo direto, nÃ£o bloquear servidor com polling.
      await this.settings.set(key, { ...pending, nextAttemptAt: now + 15000 });
    }
  }
}
