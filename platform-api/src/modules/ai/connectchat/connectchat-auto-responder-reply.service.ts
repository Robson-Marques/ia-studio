import { Injectable, Logger } from '@nestjs/common';
import { ConnectchatInboxService } from '../../comm/connectchat/connectchat-inbox.service';
import { SettingsService } from '../../core/settings/settings.service';
import { ConnectchatAutoResponderCursorService } from './connectchat-auto-responder-cursor.service';
import { isRepeatAnswer } from './connectchat-response-format';
@Injectable()
export class ConnectchatAutoResponderReplyService {
  private readonly logger = new Logger(ConnectchatAutoResponderReplyService.name);
  constructor(
    private readonly settings: SettingsService,
    private readonly inbox: ConnectchatInboxService,
    private readonly cursor: ConnectchatAutoResponderCursorService,
  ) {}
  async sendReply(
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
    const last = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
    const lastAnswer = typeof last.answer === 'string' ? last.answer : '';
    const lastAt = typeof last.at === 'number' ? last.at : 0;
    const now = Date.now();
    const stale = now - lastAt > 10 * 60 * 1000;
    const same = isRepeatAnswer(answer, lastAnswer);
    if (!stale && same) {
      await this.cursor.complete(key, sequence, claim).catch(() => undefined);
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
    const enforced = neverRepliedBefore && !/\bNete\b/i.test(answer) ? `Eu sou a Nete, da Newnet. ${answer}` : answer;
    await this.settings.set(lastKey, { answer: enforced, at: now });
    await this.inbox.sendAgentMessage(conversationId, enforced, token);
    return true;
  }
}
