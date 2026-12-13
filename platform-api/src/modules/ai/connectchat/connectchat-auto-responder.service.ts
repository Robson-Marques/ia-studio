// Atendimento web Newnet: o backend governa consultas e aÃ§Ãµes ISP com evidÃªncias
// verificadas. O LLM pode escolher a prÃ³xima investigaÃ§Ã£o dentro do catÃ¡logo
// seguro; nÃ£o escolhe cliente, nÃ£o libera gates e nÃ£o executa IXC.
// A abertura de OS reutiliza a ferramenta ISP existente e somente ocorre apÃ³s
// vÃ­nculo autenticado, quando os gates operacionais permitem.
import { createHash, randomUUID } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { AiAgent, Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ConnectchatConversation, ConnectchatMessage } from '../../../shared/integration/connectchat.client';
import { ConnectchatInboxService } from '../../comm/connectchat/connectchat-inbox.service';
import { SettingsService } from '../../core/settings/settings.service';
import { AgentRunnerService } from '../agents/agent-runner.service';
import { AgentsRepository } from '../agents/agents.repository';
import { parseConversation } from '../agents/agent-conversation';
import { ConnectchatSupportContextService, IdentifiedOperationalSnapshot } from './connectchat-support-context.service';
import { buildAttendanceProtocol } from './connectchat-attendance-protocol';
import { buildDiagnosis } from './connectchat-diagnosis';
import { extractSubscriberDocument, redactSubscriberDocuments } from './subscriber-document';
import { formatVerifiedInvoices } from './billing-response';
import { ToolRegistryService } from '../tools/tool-registry.service';
import { ToolsRepository } from '../tools/tools.repository';
import { ApprovalPolicyService } from '../approvals/approval-policy.service';
import { TechnicalCaseService } from './technical-case.service';
import { communicateTechnicalPlan } from './technical-case-planner';
import { analyzeTechnicalConversation } from './technical-conversation-state';
import {
  greetingForNewnet,
  habitualCustomerConfirmed,
  habitualCustomerQuestion,
} from './customer-dialogue';
import {
  decideTechnicalGovernance,
  shouldInterruptTechnicalExperiment,
} from './technical-case-governance';

type Cursor = {
  sequence: string;
  inflight?: string;
  lease?: number;
  claim?: string;
};

@Injectable()
export class ConnectchatAutoResponderService {
  private readonly logger = new Logger(ConnectchatAutoResponderService.name);
  private polling = false;
  private readonly bootTime = Date.now();
  // A Nete vem com TODO o catálogo do ISP disponível — o usuário final não
  // configura ferramentas; ela decide sozinha o que usar. Inclui consulta e
  // ação (2ª via, link de pagamento, desbloqueio, abrir OS, encaminhar).
  private readonly nativeIspTools = [
    'identificar_cliente', 'consultar_os_recentes', 'consultar_chamados_recentes',
    'diagnosticar_conexao', 'consultar_debitos', 'consultar_contrato', 'status_conexao',
    'status_regiao', 'segunda_via_boleto', 'gerar_link_pagamento', 'desbloqueio_confianca',
    // reiniciar_conexao/desconexão desarmados por ora (dependem de outra ferramenta;
    // seguimos esse caminho mais à frente). Religar o equipamento é pedido ao cliente
    // na conversa, não via tool de sistema.
    'abrir_os', 'encerrar_os', 'identificar_tecnologia', 'encaminhar_para_fila',
  ];

  constructor(
    private readonly settings: SettingsService,
    private readonly repository: AgentsRepository,
    private readonly runner: AgentRunnerService,
    private readonly inbox: ConnectchatInboxService,
    private readonly prisma: PrismaService,
    private readonly support: ConnectchatSupportContextService,
    private readonly toolRegistry: ToolRegistryService,
    private readonly toolsRepository: ToolsRepository,
    private readonly approvalPolicy: ApprovalPolicyService,
    private readonly technicalCases: TechnicalCaseService,
  ) {}

  // A Nete atende todas as conversas abertas quando o agente nativo estÃ¡
  // ativo. CONNECTCHAT_AI_AUTOREPLY=off Ã© apenas o interruptor de emergÃªncia.
  private enabled(): boolean {
    return process.env['CONNECTCHAT_AI_AUTOREPLY'] !== 'off';
  }

  private async isPausedForHuman(conversation: ConnectchatConversation): Promise<boolean> {
    const raw = await this.settings.getValue(`ai.connectchat.human_handoff.${conversation.id}`);
    const state = raw && typeof raw === 'object' && !Array.isArray(raw)
      ? raw as Record<string, unknown> : {};
    return state.active === true
      && state.customerRef === conversation.customerRef
      && state.globalIdentityId === conversation.globalIdentityId;
  }

  private async pauseForHuman(
    conversation: ConnectchatConversation,
    reason: string,
  ): Promise<void> {
    await this.settings.set(`ai.connectchat.human_handoff.${conversation.id}`, {
      active: true,
      customerRef: conversation.customerRef,
      globalIdentityId: conversation.globalIdentityId,
      pausedAtSequence: conversation.lastSequence,
      reason: reason.slice(0, 300),
      pausedAt: new Date().toISOString(),
    });
  }

  // Garante o catálogo completo no agente nativo (idempotente: só grava quando
  // falta algo). Preserva quaisquer outras ferramentas já marcadas.
  // NAO decorar com @Interval: e chamada de dentro do poll (recebe o agent).
  // Humaniza a fala da Nete: a temperatura varia só o COMO falar, não os fatos —
  // o grounding (não invente, só o que está no diagnóstico/ferramenta) é que trava
  // a fuga de contexto, por mais alta que ela seja. Piso aplicado em memória (não
  // grava no banco), respeitando um valor maior que o usuário tenha configurado.
  private static readonly NETE_TEMPERATURE = 0.6;

  // Prepara o agente nativo para um turno do ConnectChat: garante as ferramentas
  // ISP nativas e aplica o piso de temperatura humanizadora.
  private async prepareNativeAgent(agent: AiAgent): Promise<AiAgent> {
    const humanize = (a: AiAgent): AiAgent => ({
      ...a,
      temperature: Math.max(a.temperature, ConnectchatAutoResponderService.NETE_TEMPERATURE),
    });
    try {
      const has = new Set(agent.allowed_tools);
      const missing = this.nativeIspTools.filter((key) => !has.has(key));
      if (missing.length === 0) return humanize(agent);
      return humanize((await this.repository.update(agent.id, {
        allowed_tools: [...agent.allowed_tools, ...missing],
      })) as AiAgent);
    } catch (error) {
      this.logger.warn(`ConnectChat: ferramentas do agente nativo nao garantidas: ${(error as Error).message}`);
      return humanize(agent);
    }
  }

  // Blindagem: nenhuma etapa auxiliar (leitura de estado no IXC) pode congelar o
  // atendimento. Se nao responder no tempo, segue sem ela.
  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
    ]);
  }

  // Laco de atendimento: acorda a cada 5s para ler mensagens novas e responder.
  @Interval(5000)
  async poll(): Promise<void> {
    if (!this.enabled() || this.polling) return;
    this.polling = true;
    try {
      const raw = await this.settings.getValue('ai.native_agent_id');
      const native = raw && typeof raw === 'object' && !Array.isArray(raw)
        ? raw as Record<string, unknown> : {};
      if (typeof native.id !== 'string') return;
      const loaded = await this.repository.findById(native.id);
      if (!loaded?.is_active || !parseConversation(loaded.conversation).auto_reply) return;
      const agent = await this.prepareNativeAgent(loaded);
      const conversations = await this.inbox.listRawConversations();
      for (const conversation of conversations.filter((c) => c.status === 'OPEN')) {
        try {
          // Escalonamento real neste canal significa: o atendimento continua
          // aberto para o operador e a Nete para de responder atÃ© o reset local.
          if (await this.isPausedForHuman(conversation)) continue;
          const pendingKey = `ai.connectchat.pending_identity.${conversation.id}`;
          const rawPending = await this.settings.getValue(pendingKey);
          const pending = rawPending && typeof rawPending === 'object' && !Array.isArray(rawPending)
            ? rawPending as Record<string, unknown> : {};
          const expectedRef = typeof pending.connectionId === 'string'
            && typeof pending.customerId === 'string'
            ? `ixc:${pending.connectionId}:${pending.customerId}` : null;
          const verified = conversation.businessContact?.status === 'CUSTOMER'
            && conversation.businessContact.linkStatus === 'ACTIVE';
          if (verified && pending.consent === true && expectedRef !== null
            && conversation.customerRef?.toLowerCase() === expectedRef.toLowerCase()
            && (pending.requestIdentity === undefined
              || pending.requestIdentity === conversation.globalIdentityId)
            && pending.resumed !== true) {
            await this.respond(agent, conversation, typeof pending.reason === 'string' ? pending.reason : '');
            // Retomada sÃ³ apÃ³s checkpoint; nÃ£o processar o mesmo turno duas vezes.
            const resumeCursor = await this.settings.getValue(`ai.connectchat.resume.${conversation.id}`);
            if (BigInt(this.state(resumeCursor).sequence) >= BigInt(conversation.lastSequence)) {
              await this.settings.set(pendingKey, { ...pending, resumed: true, linkedAt: new Date().toISOString() });
            }
          } else {
            // A Ãºltima mensagem pode ser uma REVOGAÃ‡ÃƒO ("nÃ£o") ou outro CPF.
            // ProcessÃ¡-la ANTES de solicitar/concluir o vÃ­nculo evita utilizar
            // autorizaÃ§Ã£o antiga num intervalo de polling.
            await this.respond(agent, conversation);
            if (!verified) {
              const currentRaw = await this.settings.getValue(pendingKey);
              const current = currentRaw && typeof currentRaw === 'object' && !Array.isArray(currentRaw)
                ? currentRaw as Record<string, unknown> : {};
              if (current.consent === true) {
                await this.progressAuthenticatedLink(conversation, pendingKey, current);
              }
            }
          }
        } catch (error) { this.logger.warn(`ConnectChat ${conversation.id}: ${(error as Error).message}`); }
      }
    } catch (error) {
      this.logger.warn(`ConnectChat IA: ${(error as Error).message}`);
    } finally {
      this.polling = false;
    }
  }

  /**
   * A Nete inicia o pedido; o ASSINANTE aprova na sessÃ£o da PWA. Nenhum
   * operador, CPF isolado ou resposta de texto pode substituir a prova.
   * `purpose` Ã© parametrizado porque o enum efetivo Ã© da API ConnectChat,
   * nÃ£o devemos adivinhÃ¡-lo no serviÃ§o consumidor.
   */
  private async progressAuthenticatedLink(
    conversation: ConnectchatConversation,
    key: string,
    pending: Record<string, unknown>,
  ): Promise<void> {
    // Ativar somente depois de validar que a aprovaÃ§Ã£o da PWA comprova
    // titularidade/representaÃ§Ã£o do cadastro IXC correspondente.
    if (process.env['CONNECTCHAT_AI_LINKING'] !== 'on') return;
    if (!conversation.globalIdentityId || conversation.status !== 'OPEN') return;
    if (conversation.businessContact?.status === 'CUSTOMER'
      && conversation.businessContact.linkStatus === 'ACTIVE') return;
    const customerId = pending.customerId;
    const connectionId = pending.connectionId;
    if (typeof customerId !== 'string' || !/^[1-9]\d*$/.test(customerId)
      || typeof connectionId !== 'string' || !/^[0-9a-f-]{36}$/i.test(connectionId)) return;

    const now = Date.now();
    if (typeof pending.nextAttemptAt === 'number' && pending.nextAttemptAt > now) return;
    const ref = `ixc:${connectionId}:${customerId}`;
    const existing = typeof pending.requestId === 'string' ? pending.requestId : null;
    if (!existing) {
      // Repetir somente com a MESMA chave idempotente, durante a validade
      // original do pedido. ApÃ³s trÃªs tentativas, encerrar sem vincular.
      const attempts = typeof pending.requestAttempts === 'number' ? pending.requestAttempts : 0;
      const firstAt = typeof pending.requestFirstAttemptAt === 'number'
        ? pending.requestFirstAttemptAt : now;
      if (attempts >= 3 || now - firstAt >= 600000) return;
      // InstalaÃ§Ãµes podem admitir finalidades diferentes. A configuraÃ§Ã£o Ã©
      // uma decisÃ£o explÃ­cita do operador de instalaÃ§Ã£o, nÃ£o de cada chat.
      const rawPurpose = await this.settings.getValue('ai.connectchat.link_purpose');
      const purpose = typeof rawPurpose === 'string' ? rawPurpose.trim()
        : rawPurpose && typeof rawPurpose === 'object' && !Array.isArray(rawPurpose)
          ? String((rawPurpose as Record<string, unknown>).value ?? '').trim() : '';
      if (!purpose) {
        this.logger.warn('ConnectChat: finalidade ai.connectchat.link_purpose ausente; vÃ­nculo automÃ¡tico nÃ£o iniciado.');
        await this.settings.set(key, { ...pending, nextAttemptAt: now + 300000 });
        return;
      }
      const attemptState = {
        ...pending, requestAttempts: attempts + 1,
        requestFirstAttemptAt: firstAt, nextAttemptAt: now + 60000,
      };
      // Persistir ANTES da requisiÃ§Ã£o para que outras execuÃ§Ãµes observem
      // o avanÃ§o mesmo quando houver timeout ou erro de transporte.
      await this.settings.set(key, attemptState);
      try {
        const requestKey = createHash('sha256').update(`newnet-link:${conversation.id}:${conversation.globalIdentityId}:${ref}:${String(pending.requestedAt ?? '')}`).digest('hex');
        const response = await this.inbox.createAuthenticatedLinkRequest(conversation.id, ref, purpose, requestKey, conversation.globalIdentityId);
        const value = response && typeof response === 'object' ? response as Record<string, unknown> : {};
        const record = (input: unknown): Record<string, unknown> =>
          input && typeof input === 'object' && !Array.isArray(input)
            ? input as Record<string, unknown> : {};
        const candidates = [
          value.id, value.requestId, value.linkRequestId,
          record(value.request).id, record(value.linkRequest).id,
          record(value.data).id, record(record(value.data).request).id,
        ];
        const requestId = candidates.find((id) =>
          typeof id === 'string' && /^[A-Za-z0-9_-]{8,120}$/.test(id)) as string | undefined;
        if (typeof requestId !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(requestId)) {
          this.logger.warn('ConnectChat: resposta de criaÃ§Ã£o do vÃ­nculo sem ID de pedido reconhecÃ­vel.');
          await this.settings.set(key, { ...attemptState, nextAttemptAt: now + 60000 });
          return;
        }
        await this.settings.set(key, {
          ...attemptState, requestId, requestIdentity: conversation.globalIdentityId,
          requestCreatedAt: firstAt, nextAttemptAt: now + 15000,
        });
        const token = createHash('sha256').update(`newnet-link-request:${conversation.id}:${requestId}`).digest('hex').slice(0, 32);
        await this.inbox.sendAgentMessage(conversation.id,
          'Enviei um pedido de confirmacao de vinculo. Confirme na sua area de acesso para seguirmos.',
          `newnet-link-request-${token}`);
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
        ...pending, requestId: null, consent: null,
        nextAttemptAt: null, expired: true,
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

  /**
   * Reinicia somente o CONTEXTO desta conversa na Nete.
   * O histÃ³rico fÃ­sico no ConnectChat e o vÃ­nculo permanente ficam intactos.
   * Mensagens atÃ© lastSequence nÃ£o voltam a entrar no prompt nem no polling.
   */
  async resetConversationContext(conversationId: string): Promise<{ conversationId: string; resetThrough: string }> {
    const conversation = (await this.inbox.listRawConversations())
      .find((item) => item.id === conversationId);
    if (!conversation) throw new Error('Conversa ConnectChat nÃ£o encontrada.');
    if (!/^\d+$/.test(conversation.lastSequence)) throw new Error('Cursor invÃ¡lido do ConnectChat.');
    const resetThrough = conversation.lastSequence;
    const prefixes = [
      'pending_identity', 'resume', 'cursor', 'document_attempts',
      'identification_requested', 'greeting', 'technology_requested',
      'contract_requested', 'selected_contract', 'selected_access', 'recognition',
      'human_handoff',
    ];
    await this.prisma.$transaction(async (tx) => {
      await tx.systemSetting.deleteMany({
        where: { key: { in: prefixes.map((name) => `ai.connectchat.${name}.${conversationId}`) } },
      });
      await tx.systemSetting.deleteMany({
        where: { key: { startsWith: `ai.connectchat.session_os.${conversationId}.` } },
      });
      await tx.systemSetting.upsert({
        where: { key: `ai.connectchat.reset_boundary.${conversationId}` },
        create: {
          key: `ai.connectchat.reset_boundary.${conversationId}`,
          value: { sequence: resetThrough, resetAt: new Date().toISOString() },
        },
        update: { value: { sequence: resetThrough, resetAt: new Date().toISOString() } },
      });
      await tx.systemSetting.upsert({
        where: { key: `ai.connectchat.cursor.${conversationId}` },
        create: { key: `ai.connectchat.cursor.${conversationId}`, value: { sequence: resetThrough } },
        update: { value: { sequence: resetThrough } },
      });
    });
    await this.technicalCases.cancelConversation(
      conversationId, 'O contexto local da Nete foi limpo pelo operador.');
    return { conversationId, resetThrough };
  }

  private async aiContextScope(conversationId: string): Promise<string> {
    const raw = await this.settings.getValue(`ai.connectchat.reset_boundary.${conversationId}`);
    const record = raw && typeof raw === 'object' && !Array.isArray(raw)
      ? raw as Record<string, unknown> : {};
    const sequence = typeof record.sequence === 'string' && /^\d+$/.test(record.sequence)
      ? record.sequence : null;
    const recogRaw = await this.settings.getValue(`ai.connectchat.recognition.${conversationId}`);
    const recog = recogRaw && typeof recogRaw === 'object' && !Array.isArray(recogRaw)
      ? recogRaw as Record<string, unknown> : {};
    const base = sequence ? `${conversationId}:after:${sequence}` : conversationId;
    return typeof recog.scopeId === 'string' ? `${base}:customer:${recog.scopeId}` : base;
  }

  private state(raw: unknown): Cursor {
    const row = raw && typeof raw === 'object' && !Array.isArray(raw)
      ? raw as Record<string, unknown> : {};
    return {
      sequence: typeof row.sequence === 'string' && /^\d+$/.test(row.sequence) ? row.sequence : '0',
      inflight: typeof row.inflight === 'string' ? row.inflight : undefined,
      lease: typeof row.lease === 'number' ? row.lease : undefined,
      claim: typeof row.claim === 'string' ? row.claim : undefined,
    };
  }

  private async checkpoint(key: string, sequence: string): Promise<void> {
    await this.prisma.systemSetting.upsert({
      where: { key },
      create: { key, value: { sequence } },
      update: { value: { sequence } },
    });
  }

  // Serializa todos os workers atravÃ©s de advisory lock + cursor com lease.
  // NÃ£o usa lock de memÃ³ria como garantia de deduplicaÃ§Ã£o.
  private async claim(key: string, sequence: string, claim: string): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<Array<{ acquired: boolean }>>`SELECT pg_try_advisory_xact_lock(hashtext(${key}), 7236) AS acquired`;
      if (!lock[0]?.acquired) return false;
      const row = await tx.systemSetting.findUnique({ where: { key } });
      const current = this.state(row?.value);
      if (BigInt(current.sequence) >= BigInt(sequence)) return false;
      if (current.lease && current.lease > Date.now()) return false;
      const value = { ...current, inflight: sequence, lease: Date.now() + 180000, claim };
      await tx.systemSetting.upsert({
        where: { key },
        create: { key, value: value as Prisma.InputJsonValue },
        update: { value: value as Prisma.InputJsonValue },
      });
      return true;
    });
  }

  private async complete(key: string, sequence: string, claim: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const lock = await tx.$queryRaw<Array<{ acquired: boolean }>>`SELECT pg_advisory_xact_lock(hashtext(${key}), 7236)::text AS acquired`;
      void lock;
      const row = await tx.systemSetting.findUnique({ where: { key } });
      const current = this.state(row?.value);
      if (current.claim !== claim) return;
      const resolved = BigInt(sequence) > BigInt(current.sequence) ? sequence : current.sequence;
      await tx.systemSetting.update({ where: { key }, data: { value: { sequence: resolved } } });
    });
  }

  /** Bloqueia eco da mesma resposta, inclusive com pequenas trocas de palavras. */
  private isRepeat(answer: string, previous: ConnectchatMessage[]): boolean {
    const tokens = (text: string) => new Set(text.toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/).filter((part) => part.length > 2));
    const a = tokens(answer);
    if (a.size < 4) return false;
    return previous.filter((m) => m.senderKind === 'BUSINESS' && !!m.body)
      .slice(-4).some((m) => {
        const b = tokens(m.body);
        const common = [...a].filter((word) => b.has(word)).length;
        const overlap = common / Math.max(a.size, b.size, 1);
        return overlap >= 0.82;
      });
  }


  private async sendReply(
    conversationId: string,
    answer: string,
    token: string,
    key: string,
    sequence: string,
    claim: string,
  ): Promise<boolean> {
    const lastKey = 'ai.connectchat.last_answer.' + conversationId;
    const raw = await this.settings.getValue(lastKey);
    const neverRepliedBefore = raw === null || raw === undefined;
    const last = raw && typeof raw === 'object' && !Array.isArray(raw)
      ? raw as Record<string, unknown> : {};
    const lastAnswer = typeof last.answer === 'string' ? last.answer : '';
    const lastAt = typeof last.at === 'number' ? last.at : 0;
    const now = Date.now();

    const stale = now - lastAt > 10 * 60 * 1000;
    const same = this.isRepeatAnswer(answer, lastAnswer);

    if (!stale && same) {
      await this.complete(key, sequence, claim).catch(() => undefined);
      this.logger.warn('ConnectChat eco bloqueado para conversa ' + conversationId + ': resposta repetida suprimida.');
      return false;
    }

    // Regra de código (não de prompt): a PRIMEIRA mensagem da Nete numa conversa
    // precisa identificar quem está respondendo — o modelo tem liberdade de
    // redigir o corpo, mas a identificação não é opcional. Se faltar, o código
    // prepende uma linha curta; se o modelo já se apresentou (menciona "Nete"),
    // não duplicamos. "Primeiro turno" = nunca houve resposta da Nete nessa
    // conversa (lastKey nunca foi gravado). Ver print 05/12: cliente identificado
    // recebia só "Bom dia, Alan!" sem apresentação — vazamento de obrigação em
    // instrução de prompt.
    const enforced = (neverRepliedBefore && !/\bNete\b/i.test(answer))
      ? `Eu sou a Nete, da Newnet. ${answer}`
      : answer;

    await this.settings.set(lastKey, { answer: enforced, at: now });
    await this.inbox.sendAgentMessage(conversationId, enforced, token);
    return true;
  }

  private isRepeatAnswer(a: string, b: string): boolean {
    if (!a || !b) return false;
    const tokens = (text: string) => new Set(text.toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/).filter((part) => part.length > 2));
    const ta = tokens(a);
    const tb = tokens(b);
    if (ta.size < 4 || tb.size < 4) return false;
    const common = [...ta].filter((w) => tb.has(w)).length;
    return common / Math.max(ta.size, tb.size, 1) >= 0.80;
  }

  // Leitura em chat: uma frase por linha. Determinístico e conservador — só
  // quebra após . ! ? seguido de espaço e início de nova frase (maiúscula/acento
  // /aspas). NÃO quebra decimais, IP, hora (18:35), CPF nem valores (R$ 89,90).
  // Garante o resultado independentemente de o modelo ter formatado ou não.
  private breakSentences(text: string): string {
    if (!text) return text;
    return text
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((para) => para.replace(/([.!?])\s+(?=[A-ZÀ-ÖØ-Þ"'])/g, '$1\n').replace(/[ \t]+$/g, ''))
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  // ─── Atendimento orientado a INTENÇÃO (Nete / ConnectChat) ──────────────
  // O agente CONDUZ: entende a intenção, usa as ferramentas ISP e responde de
  // forma humana e variável. A IDENTIDADE/princípios da Nete vivem em
  // `connectchat-attendance-protocol.ts`; o DIAGNÓSTICO determinístico do cliente
  // (estado + conduta por estado) em `connectchat-diagnosis.ts`. O backend mantém
  // os gates — conexão/ERP auto-resolvida pelas tools (a IA nunca escolhe id de
  // infra), dado sensível escopado pela conexão verificada. Aqui NÃO há máquina de
  // estados de atendimento: só o encanamento do canal (cursor/claim/debounce/dedup)
  // e a montagem de protocolo + diagnóstico como instruções do atendimento.
  private async respond(agent: AiAgent, conversation: ConnectchatConversation, resumeReason?: string): Promise<void> {
    void resumeReason;
    const sequence = conversation.lastSequence;
    if (!/^\d+$/.test(sequence) || BigInt(sequence) === 0n) return;
    const key = `ai.connectchat.cursor.${conversation.id}`;
    const raw = await this.settings.getValue(key);
    const current = this.state(raw);
    if (BigInt(current.sequence) >= BigInt(sequence)) return;

    // Fronteira de reset: o operador pode limpar o contexto local da conversa.
    const boundaryRaw = await this.settings.getValue(`ai.connectchat.reset_boundary.${conversation.id}`);
    const boundaryRecord = boundaryRaw && typeof boundaryRaw === 'object' && !Array.isArray(boundaryRaw)
      ? boundaryRaw as Record<string, unknown> : {};
    const boundarySequence = typeof boundaryRecord.sequence === 'string' && /^\d+$/.test(boundaryRecord.sequence)
      ? BigInt(boundaryRecord.sequence) : 0n;
    if (BigInt(sequence) <= boundarySequence) return;

    const after = BigInt(sequence) > 50n ? (BigInt(sequence) - 50n).toString() : '0';
    const windowMessages = (await this.inbox.getMessages(conversation.id, after, 100) as ConnectchatMessage[])
      .filter((m) => /^\d+$/.test(m.serverSequence) && BigInt(m.serverSequence) > boundarySequence);
    const last = windowMessages.at(-1);
    if (!last || last.serverSequence !== sequence) return;
    if (last.senderKind !== 'CUSTOMER' || !last.body?.trim()) {
      await this.checkpoint(key, sequence);
      return;
    }
    const createdAt = Date.parse(last.createdAt);
    if (!Number.isFinite(createdAt)) return;
    // Ignora o passado anterior à subida do serviço, mas responde o 1º contato novo.
    if (!raw && createdAt < this.bootTime - 2000) {
      await this.checkpoint(key, sequence);
      return;
    }
    // Debounce: junta o bloco de mensagens seguidas antes de responder.
    const delay = parseConversation(agent.conversation).debounce_seconds * 1000;
    if (Date.now() - createdAt < delay) return;

    const claim = randomUUID();
    if (!(await this.claim(key, sequence, claim))) return;

    try {
      const context = await this.inbox.contextForAgentPreview(conversation.id);
      const messages = context.messages.filter((m) => /^\d+$/.test(m.serverSequence)
        && BigInt(m.serverSequence) > boundarySequence);
      const newest = messages.at(-1);
      if (!newest || newest.serverSequence !== sequence || newest.senderKind !== 'CUSTOMER') {
        await this.complete(key, sequence, claim);
        return;
      }

      // Histórico para dar CONTINUIDADE ao agente (turnos anteriores da conversa).
      const history = messages
        .filter((m) => typeof m.body === 'string' && m.body.trim())
        .slice(-25, -1)
        .map((m) => ({
          role: (m.senderKind === 'CUSTOMER' ? 'user' : 'assistant') as 'user' | 'assistant',
          content: m.body.slice(0, 4000),
        }));

      // Escopo do run: canal + conversa. As tools ISP auto-resolvem a conexão/ERP
      // pela config curada (a IA nunca escolhe id de infra) e usam channel/session
      // + cc_identity/cc_sequence para vincular o assinante e encaminhar à fila
      // DESTE canal (ConnectChat), sem tocar no caminho do WhatsApp.
      const convo = context.conversation;
      const scopeKeys: Record<string, string> = {
        channel: 'connectchat',
        session: conversation.id,
        connectchat_conversation: await this.aiContextScope(conversation.id),
        cc_sequence: sequence,
      };
      if (typeof convo.globalIdentityId === 'string' && convo.globalIdentityId) {
        scopeKeys['cc_identity'] = convo.globalIdentityId;
      }

      // Cliente vinculado: resolve o titular (nome + CPF/CNPJ) para o agente
      // consultar o IXC sem pedir o documento de novo ao cliente.
      const identified = context.verified
        ? await this.inbox.resolveLinkedCustomer(convo).catch(() => null)
        : null;
      // Camada 2 (estado do cliente no sistema), recém-lida a cada turno — efêmera
      // da sessão, nunca misturada com a conversa.
      const support = context.verified
        ? await this.withTimeout(this.support.byVerifiedConversation(convo, newest.body), 10000).catch(() => null)
        : null;
      const billing = context.verified
        ? await this.withTimeout(this.support.billingForVerifiedConversation(convo), 8000).catch(() => null)
        : null;
      let systemMemory: string | null = null;
      try {
        systemMemory = buildDiagnosis(identified, support, billing);
      } catch (error) {
        this.logger.warn(`ConnectChat: memoria de sessao indisponivel: ${(error as Error).message}`);
      }

      await this.inbox.setAgentTyping(conversation.id, 'started').catch(() => undefined);
      const result = await this.runner
        .run({
          agentId: agent.id,
          input: newest.body.slice(0, 8000),
          history,
          createdBy: null,
          scopeKeys,
          channelInstructions: systemMemory
            ? buildAttendanceProtocol(identified) + '\n\n' + systemMemory
            : buildAttendanceProtocol(identified),
          dryRun: false,
        })
        .finally(() => {
          void this.inbox.setAgentTyping(conversation.id, 'stopped').catch(() => undefined);
        });

      // A inferência pode demorar: revalida a conversa antes de enviar.
      const fresh = await this.inbox.contextForAgentPreview(conversation.id);
      if (fresh.conversation.status !== 'OPEN' || fresh.conversation.lastSequence !== sequence) {
        await this.complete(key, sequence, claim);
        return;
      }

      const output = result.status === 'COMPLETED' && typeof result.output === 'string'
        ? result.output.trim() : '';
      const reply = this.breakSentences(output
        || 'Tive uma dificuldade técnica aqui agora para concluir. Vou acionar um atendente para seguir com você.');
      const token = createHash('sha256')
        .update(`newnet-agent:${conversation.id}:${sequence}`).digest('hex').slice(0, 32);
      await this.sendReply(conversation.id, reply, `newnet-agent-${token}`, key, sequence, claim);
      await this.complete(key, sequence, claim);
    } catch (error) {
      this.logger.warn(`Resposta ConnectChat ${conversation.id}: ${(error as Error).message}`);
      await this.complete(key, sequence, claim).catch(() => undefined);
    }
  }
}
