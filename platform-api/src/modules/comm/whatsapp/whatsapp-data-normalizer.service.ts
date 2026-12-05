// Varredura de dados UMA execução no boot — correção da RAIZ, não fallback.
//
// Problema: o sync antigo (antes da v0.13.1) gravava, em alguns casos, o nome do
// próprio business como `contact_name` do cliente (a WAHA devolve o nosso pushName
// como notifyName do outro lado em respostas automáticas de template). O resultado
// foi o histórico cheio de chats com "Newnet Telecom" ostentando como nome do
// cliente.
//
// Correção: apagar no banco todas as ocorrências onde `contact_name` é LITERALMENTE
// igual ao `display_name` do business da respectiva connection. É idempotente
// (rodar de novo não faz nada quando já está limpo), seguro (só limpa o que foi
// defeito claro — nome do business como nome do cliente) e NÃO depende de qualquer
// cura em leitura: depois dessa varredura, a listagem mostra o banco cru.
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../../shared/prisma/prisma.service';

@Injectable()
export class WhatsappDataNormalizerService implements OnModuleInit {
  private readonly logger = new Logger(WhatsappDataNormalizerService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit(): Promise<void> {
    // Rodar fora do caminho crítico de boot — não bloqueia a subida da API.
    // Se falhar, loga e segue; a consistência é desejável, não bloqueante.
    setImmediate(() => { void this.normalizeContactNames(); });
  }

  private async normalizeContactNames(): Promise<void> {
    try {
      const connections = await this.prisma.connection.findMany({
        select: { id: true, config: true },
      });
      let total = 0;
      for (const conn of connections) {
        const config = (conn.config ?? {}) as Record<string, unknown>;
        const displayName = typeof config['display_name'] === 'string'
          ? (config['display_name'] as string).trim()
          : '';
        if (!displayName) continue;
        // comparação case-insensitive via SQL — Postgres com `lower()`
        const result = await this.prisma.$executeRaw`
          UPDATE comm_whatsapp_chats
             SET contact_name = NULL
           WHERE connection_id = ${conn.id}
             AND contact_name IS NOT NULL
             AND lower(trim(contact_name)) = lower(trim(${displayName}))
        `;
        if (result > 0) {
          this.logger.log(`Normalizei ${result} chat(s) da connection ${conn.id}: contact_name igual ao display_name "${displayName}" foi apagado.`);
          total += result;
        }
      }
      if (total > 0) {
        this.logger.log(`Varredura de contact_name: ${total} chat(s) corrigido(s) no total.`);
      }
    } catch (error) {
      this.logger.warn(`Varredura de contact_name falhou: ${(error as Error).message}`);
    }
  }
}
