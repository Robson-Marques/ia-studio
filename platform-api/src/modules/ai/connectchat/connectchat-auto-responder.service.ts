// Atendimento web Newnet: o backend governa consultas e aÃ§Ãµes ISP com evidÃªncias
// verificadas. O LLM pode escolher a prÃ³xima investigaÃ§Ã£o dentro do catÃ¡logo
// seguro; nÃ£o escolhe cliente, nÃ£o libera gates e nÃ£o executa IXC.
// A abertura de OS reutiliza a ferramenta ISP existente e somente ocorre apÃ³s
// vÃ­nculo autenticado, quando os gates operacionais permitem.
import { createHash, randomUUID } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { AiAgent } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ConnectchatConversation, ConnectchatMessage } from '../../../shared/integration/connectchat.client';
import { ConnectchatInboxService } from '../../comm/connectchat/connectchat-inbox.service';
import { SettingsService } from '../../core/settings/settings.service';
import { AgentRunnerService } from '../agents/agent-runner.service';
import { AgentsRepository } from '../agents/agents.repository';
import { parseConversation } from '../agents/agent-conversation';
import { ConnectchatSupportContextService, IdentifiedOperationalSnapshot } from './connectchat-support-context.service';
import { ConnectchatAutoResponderCursorService } from './connectchat-auto-responder-cursor.service';
import { ConnectchatAuthenticatedLinkService } from './connectchat-authenticated-link.service';
import { ConnectchatAutoResponderReplyService } from './connectchat-auto-responder-reply.service';
import { breakSentences } from './connectchat-response-format';
import { commercialReferral } from './commercial-referral';
import { buildAttendanceProtocol } from './connectchat-attendance-protocol';
import { buildDiagnosis } from './connectchat-diagnosis';
import { extractSubscriberDocument, isValidSubscriberDocument, redactSubscriberDocuments } from './subscriber-document';
import { formatVerifiedInvoices } from './billing-response';
import { ToolRegistryService } from '../tools/tool-registry.service';
import { ToolsRepository } from '../tools/tools.repository';
import { ApprovalPolicyService } from '../approvals/approval-policy.service';
import { TechnicalCaseService } from './technical-case.service';
import { communicateTechnicalPlan } from './technical-case-planner';
import { analyzeTechnicalConversation } from './technical-conversation-state';
import {
  locatedCustomerQuestion,
  identityConfirmation,
} from './customer-dialogue';
import {
  decideTechnicalGovernance,
  shouldInterruptTechnicalExperiment,
} from './technical-case-governance';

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
    private readonly cursor: ConnectchatAutoResponderCursorService,
    private readonly authenticatedLink: ConnectchatAuthenticatedLinkService,
    private readonly replyService: ConnectchatAutoResponderReplyService,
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
          if (pending.consent === true && typeof pending.confirmationSequence === 'string' && /^\d+$/.test(pending.confirmationSequence)
            && conversation.lastCustomerSequence && /^\d+$/.test(conversation.lastCustomerSequence)
            && BigInt(conversation.lastCustomerSequence) > BigInt(pending.confirmationSequence)) {
            await this.settings.set(pendingKey, { consent: false, awaitingConfirmation: false });
            await this.respond(agent, conversation);
            continue;
          }
          if (verified && pending.consent === true && expectedRef !== null
            && conversation.customerRef?.toLowerCase() === expectedRef.toLowerCase()
            && (pending.requestIdentity === undefined
              || pending.requestIdentity === conversation.globalIdentityId)
            && pending.resumed !== true) {
            if (await this.resumeAfterIdentity(agent, conversation, pending)) {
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
                await this.authenticatedLink.progressAuthenticatedLink(conversation, pendingKey, current);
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

  // ─── Atendimento orientado a INTENÇÃO (Nete / ConnectChat) ──────────────
  // O agente CONDUZ: entende a intenção, usa as ferramentas ISP e responde de
  // forma humana e variável. A IDENTIDADE/princípios da Nete vivem em
  // `connectchat-attendance-protocol.ts`; o DIAGNÓSTICO determinístico do cliente
  // (estado + conduta por estado) em `connectchat-diagnosis.ts`. O backend mantém
  // os gates — conexão/ERP auto-resolvida pelas tools (a IA nunca escolhe id de
  // infra), dado sensível escopado pela conexão verificada. Aqui NÃO há máquina de
  // estados de atendimento: só o encanamento do canal (cursor/claim/debounce/dedup)
  // e a montagem de protocolo + diagnóstico como instruções do atendimento.
  private async resumeAfterIdentity(
    agent: AiAgent, conversation: ConnectchatConversation, pending: Record<string, unknown>,
  ): Promise<boolean> {
    const sequence = typeof pending.documentSequence === 'string' && /^\d+$/.test(pending.documentSequence)
      ? pending.documentSequence : null;
    if (!sequence || !conversation.globalIdentityId) return false;
    const key = `ai.connectchat.resume.${conversation.id}`;
    const raw = await this.settings.getValue(key);
    if (BigInt(this.cursor.state(raw).sequence) >= BigInt(sequence)) return true;
    const claim = randomUUID();
    if (!(await this.cursor.claim(key, sequence, claim))) return false;
    try {
      const context = await this.inbox.contextForAgentPreview(conversation.id);
      const prior = context.messages.filter((message) => message.senderKind === 'CUSTOMER'
        && /^\d+$/.test(message.serverSequence) && BigInt(message.serverSequence) < BigInt(sequence));
      const request = [...prior].reverse().find((message) => message.body?.trim()
        && !extractSubscriberDocument(message.body)
        && !identityConfirmation(message.body)
        && !/^(oi|ol[aá]|bom dia|boa tarde|boa noite)[!. ]*$/i.test(message.body.trim()));
      const token = createHash('sha256').update(`newnet-resume:${conversation.id}:${sequence}`).digest('hex').slice(0, 32);
      let answer = 'Obrigada por confirmar. Como posso ajudar você?';
      if (request && context.verified) {
        const identified = await this.inbox.resolveLinkedCustomer(context.conversation).catch(() => null);
        const support = await this.withTimeout(this.support.byVerifiedConversation(context.conversation, request.body), 10000).catch(() => null);
        const billing = await this.withTimeout(this.support.billingForVerifiedConversation(context.conversation), 8000).catch(() => null);
        const memory = buildDiagnosis(identified, support, billing);
        const result = await this.runner.run({
          agentId: agent.id, input: redactSubscriberDocuments(request.body), history: [], createdBy: null,
          scopeKeys: { channel: 'connectchat', session: conversation.id,
            connectchat_conversation: await this.aiContextScope(conversation.id),
            cc_sequence: sequence, cc_identity: conversation.globalIdentityId },
          channelInstructions: buildAttendanceProtocol(identified) + (memory ? '\n\n' + memory : ''),
          dryRun: false,
        });
        answer = result.status === 'COMPLETED' && typeof result.output === 'string' && result.output.trim()
          ? breakSentences(result.output) : 'Não consegui concluir agora. Um atendente pode continuar com você.';
      }
      const fresh = await this.inbox.contextForAgentPreview(conversation.id);
      if (fresh.conversation.status === 'OPEN' && fresh.conversation.lastSequence === context.conversation.lastSequence) {
        await this.replyService.sendReply(conversation.id, answer, `newnet-resume-${token}`, key, sequence, claim);
      }
      await this.cursor.complete(key, sequence, claim);
      return true;
    } catch (error) {
      this.logger.warn(`Retomada ConnectChat ${conversation.id}: ${(error as Error).message}`);
      return false;
    }
  }

  private async respond(agent: AiAgent, conversation: ConnectchatConversation): Promise<void> {
    const sequence = conversation.lastSequence;
    if (!/^\d+$/.test(sequence) || BigInt(sequence) === 0n) return;
    const key = `ai.connectchat.cursor.${conversation.id}`;
    const raw = await this.settings.getValue(key);
    const current = this.cursor.state(raw);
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
      await this.cursor.checkpoint(key, sequence);
      return;
    }
    const createdAt = Date.parse(last.createdAt);
    if (!Number.isFinite(createdAt)) return;
    // Ignora o passado anterior à subida do serviço, mas responde o 1º contato novo.
    if (!raw && createdAt < this.bootTime - 2000) {
      await this.cursor.checkpoint(key, sequence);
      return;
    }
    // Debounce: junta o bloco de mensagens seguidas antes de responder.
    const delay = parseConversation(agent.conversation).debounce_seconds * 1000;
    if (Date.now() - createdAt < delay) return;

    const claim = randomUUID();
    if (!(await this.cursor.claim(key, sequence, claim))) return;

    try {
      const context = await this.inbox.contextForAgentPreview(conversation.id);
      const messages = context.messages.filter((m) => /^\d+$/.test(m.serverSequence)
        && BigInt(m.serverSequence) > boundarySequence);
      const newest = messages.at(-1);
      if (!newest || newest.serverSequence !== sequence || newest.senderKind !== 'CUSTOMER') {
        await this.cursor.complete(key, sequence, claim);
        return;
      }

      // Nova contratação é atendida pelo comercial. Não solicitar endereço ou
      // documento que o canal não consegue usar para consultar disponibilidade.
      const previousBusiness = messages.slice(0, -1).reverse().find((m) => m.senderKind === 'BUSINESS');
      const previousBusinessText = [previousBusiness?.body, ...(previousBusiness?.actions ?? []).map((a) => a.url)].filter(Boolean).join('\n');
      const sendIdentityReply = async (answer: string) => {
        const token = createHash('sha256').update(`newnet-agent:${conversation.id}:${sequence}`).digest('hex').slice(0, 32);
        await this.replyService.sendReply(conversation.id, answer, `newnet-agent-${token}`, key, sequence, claim);
        await this.cursor.complete(key, sequence, claim);
      };
      const pendingKey = `ai.connectchat.pending_identity.${conversation.id}`;
      const pendingRaw = await this.settings.getValue(pendingKey);
      const pending = pendingRaw && typeof pendingRaw === 'object' && !Array.isArray(pendingRaw)
        ? pendingRaw as Record<string, unknown> : {};
      const document = extractSubscriberDocument(newest.body);
      if (document) {
        if (!isValidSubscriberDocument(document)) {
          await sendIdentityReply('Esse CPF ou CNPJ parece estar incompleto ou inválido. Pode conferir e enviar novamente?');
          return;
        }
        const found = await this.withTimeout(this.support.lookupDocument(document), 10000)
          .catch(() => ({ status: 'UNAVAILABLE' as const }));
        if (found.status !== 'FOUND' || !found.customerId || !found.connectionId) {
          await sendIdentityReply(found.status === 'NOT_FOUND'
            ? 'Não localizei o cadastro com esse CPF ou CNPJ. Pode conferir os números?'
            : 'Não consegui consultar o cadastro agora. Vou precisar que um atendente continue com você.');
          return;
        }
        await this.settings.set(pendingKey, {
          customerId: found.customerId, connectionId: found.connectionId,
          requestIdentity: conversation.globalIdentityId, awaitingConfirmation: true,
          documentSequence: sequence,
          requestedAt: new Date().toISOString(),
        });
        await sendIdentityReply(locatedCustomerQuestion(found.name ?? null, !previousBusiness));
        return;
      }
      let confirmedLinked = false;
      if (pending.awaitingConfirmation === true && pending.requestIdentity === conversation.globalIdentityId) {
        const confirmation = identityConfirmation(newest.body);
        if (confirmation === 'NO') {
          await this.settings.set(pendingKey, { awaitingConfirmation: false, consent: false });
          await sendIdentityReply('Tudo bem. Informe o CPF ou CNPJ do titular correto, por favor.');
          return;
        }
        if (confirmation === 'YES') {
          await this.settings.set(pendingKey, { ...pending, awaitingConfirmation: false, consent: true,
            confirmationSequence: sequence });
          const linked = conversation.businessContact?.status === 'CUSTOMER'
            && conversation.businessContact.linkStatus === 'ACTIVE'
            && conversation.customerRef?.toLowerCase() === `ixc:${pending.connectionId}:${pending.customerId}`.toLowerCase();
          if (linked) {
            confirmedLinked = true;
            await this.settings.set(pendingKey, { ...pending, awaitingConfirmation: false, consent: true,
              confirmationSequence: sequence, resumed: true });
          } else if (conversation.businessContact?.linkStatus !== 'ACTIVE' && process.env['CONNECTCHAT_AI_LINKING'] === 'on') {
            await sendIdentityReply('Obrigada por confirmar. Vamos validar o vínculo na sua área de acesso para seguir com o atendimento.');
            return;
          } else {
            await sendIdentityReply('Obrigada por confirmar. Um atendente precisa validar o vínculo antes de consultar ou alterar sua conta.');
            await this.pauseForHuman(conversation, 'Vínculo autenticado indisponível.');
            return;
          }
        }
        if (!confirmedLinked) {
          await sendIdentityReply('Só para confirmar, o atendimento é para o titular do cadastro que localizei?');
          return;
        }
      }
      const referral = commercialReferral(newest.body, previousBusinessText);
      if (referral) {
        const token = createHash('sha256').update(`newnet-agent:${conversation.id}:${sequence}`).digest('hex').slice(0, 32);
        await this.replyService.sendReply(conversation.id, referral, `newnet-agent-${token}`, key, sequence, claim);
        await this.cursor.complete(key, sequence, claim);
        return;
      }

      // Histórico para dar CONTINUIDADE ao agente (turnos anteriores da conversa).
      const history = messages
        .filter((m) => typeof m.body === 'string' && m.body.trim())
        .slice(-25, -1)
        .map((m) => ({
          role: (m.senderKind === 'CUSTOMER' ? 'user' : 'assistant') as 'user' | 'assistant',
          content: redactSubscriberDocuments(m.body).slice(0, 4000),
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
          input: confirmedLinked ? 'O cliente confirmou que o atendimento é para o titular localizado. Continue o atendimento do problema já informado, sem pedir o CPF novamente.'
            : redactSubscriberDocuments(newest.body).slice(0, 8000),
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
        await this.cursor.complete(key, sequence, claim);
        return;
      }

      const output = result.status === 'COMPLETED' && typeof result.output === 'string'
        ? result.output.trim() : '';
      const reply = breakSentences(output
        || 'Tive uma dificuldade técnica aqui agora para concluir. Vou acionar um atendente para seguir com você.');
      const token = createHash('sha256')
        .update(`newnet-agent:${conversation.id}:${sequence}`).digest('hex').slice(0, 32);
      await this.replyService.sendReply(conversation.id, reply, `newnet-agent-${token}`, key, sequence, claim);
      await this.cursor.complete(key, sequence, claim);
    } catch (error) {
      this.logger.warn(`Resposta ConnectChat ${conversation.id}: ${(error as Error).message}`);
      await this.cursor.complete(key, sequence, claim).catch(() => undefined);
    }
  }
}
