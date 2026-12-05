// Limpeza do histórico de WhatsApp do banco — execução ÚNICA pedida pelo
// Robson na v0.13.7 (chats antigos sujos com LID como phone e contact_name
// errado de syncs anteriores; decidimos zerar o histórico e observar só as
// mensagens novas chegando com o código já consertado).
//
// Características:
// - Roda UMA só vez por marcação em settings (`system.wipe_whatsapp_history_v0_13_7`).
//   Depois de executar, grava a marcação; reboots seguintes não repetem.
// - Apaga mensagens, eventos de atendimento e os próprios chats do WhatsApp.
//   ConnectChat fica fora (as conversas vêm ao vivo do sistema externo; nossa
//   tabela ConnectchatAttendance é só estado de atendimento).
// - Tudo em uma só transação; se falhar, nada é apagado.
// - NÃO é fallback: é uma rotina de manutenção explícita, visível no CHANGELOG e
//   marcada no banco.
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { SettingsService } from '../../core/settings/settings.service';

const WIPE_FLAG_KEY = 'system.wipe_whatsapp_history_v0_13_7';

@Injectable()
export class WhatsappHistoryWipeService implements OnModuleInit {
  private readonly logger = new Logger(WhatsappHistoryWipeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async onModuleInit(): Promise<void> {
    setImmediate(() => { void this.runOnce(); });
  }

  private async runOnce(): Promise<void> {
    try {
      const already = await this.settings.getValue(WIPE_FLAG_KEY);
      if (already) return; // já executou uma vez; não repete

      const result = await this.prisma.$transaction(async (tx) => {
        const messages = await tx.whatsappMessage.deleteMany({});
        const events = await tx.whatsappChatEvent.deleteMany({});
        const chats = await tx.whatsappChat.deleteMany({});
        return { messages: messages.count, events: events.count, chats: chats.count };
      });

      await this.settings.set(WIPE_FLAG_KEY, {
        at: new Date().toISOString(),
        messages_deleted: result.messages,
        events_deleted: result.events,
        chats_deleted: result.chats,
      });

      this.logger.log(
        `Limpeza do histórico WhatsApp (v0.13.7) concluída: ${result.messages} mensagens, ` +
        `${result.events} eventos de atendimento e ${result.chats} chats apagados. As conversas novas serão ` +
        `criadas do zero com o código já consertado.`,
      );
    } catch (error) {
      this.logger.warn(`Limpeza do histórico WhatsApp (v0.13.7) falhou: ${(error as Error).message}`);
    }
  }
}
