// Varredura de dados UMA execução no boot — correções da RAIZ, não fallback em
// leitura. Duas rotinas independentes, aditivas e idempotentes:
//
// 1) `normalizeContactNames` — apaga `contact_name` do banco quando é igual ao
//    `display_name` do business da connection. Defeito gravado pelo sync antigo
//    (antes da v0.13.1 fechar a gravação): a WAHA devolvia o pushName do nosso
//    lado como notifyName do outro lado em respostas automáticas de template, e
//    várias conversas ficaram com "Newnet Telecom" ostentando como nome do
//    cliente. Depois dessa varredura, a listagem mostra o banco cru.
//
// 2) `resolveLidPhones` — pede à WAHA o mapa oficial de LID→telefone real (via
//    `GET /api/{session}/lids?limit=&offset=`, endpoint documentado em
//    how-to/contacts) e atualiza `phone` dos chats cujo valor atual é um LID
//    (14-15 dígitos) para o número real resolvido pela WAHA. Dado real entra no
//    banco — SEM camuflagem. Se o Store do NOWEB estiver desligado, nenhum LID é
//    resolvido e o log explica por quê (`config.noweb.store.enabled` precisa ser
//    true pra WAHA responder os endpoints de Lids/Contacts).
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Connection } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { SecretsService } from '../../integration/secrets/secrets.service';
import { WahaRefs, getWahaSession, isWahaStoreEnabled, listWahaLidMappings, resolveWahaRuntime } from '../../../shared/integration/waha.client';

@Injectable()
export class WhatsappDataNormalizerService implements OnModuleInit {
  private readonly logger = new Logger(WhatsappDataNormalizerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: SecretsService,
  ) {}

  async onModuleInit(): Promise<void> {
    // Rodar fora do caminho crítico de boot — não bloqueia a subida da API.
    // As falhas são logadas e não propagam; a consistência é desejável, não
    // bloqueante para o resto do app.
    setImmediate(() => {
      void this.normalizeContactNames();
      void this.resolveLidPhones();
    });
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

  private async resolveLidPhones(): Promise<void> {
    try {
      const connections = await this.prisma.connection.findMany({
        where: { secret_id: { not: null } },
        select: { id: true, config: true, secret_id: true },
      });
      for (const conn of connections) {
        await this.resolveLidPhonesForConnection(conn).catch((error) => {
          this.logger.warn(`Resolução de LIDs da connection ${conn.id} falhou: ${(error as Error).message}`);
        });
      }
    } catch (error) {
      this.logger.warn(`Varredura de LIDs falhou: ${(error as Error).message}`);
    }
  }

  private async resolveLidPhonesForConnection(connection: Pick<Connection, 'id' | 'config' | 'secret_id'>): Promise<void> {
    const refs = await this.refs(connection);
    if (!refs) return; // connection sem runtime WAHA — não é defeito, só não é WAHA

    // Verificar Store do NOWEB — sem ele, a WAHA não responde Lids nem Contacts.
    const session = await getWahaSession(refs).catch(() => null);
    if (!session) {
      this.logger.warn(`Resolução de LIDs (${connection.id}): sessão WAHA não encontrada; pulando.`);
      return;
    }
    if (!isWahaStoreEnabled(session)) {
      this.logger.warn(
        `Resolução de LIDs (${connection.id}): o Store do NOWEB está DESLIGADO (config.noweb.store.enabled=false). ` +
        `Sem Store, a WAHA não responde os endpoints de Lids/Contacts e o telefone real dos LIDs é inatingível pela API. ` +
        `Habilite o Store na sessão (POST /api/sessions com config.noweb.store.enabled=true e re-escaneie o QR) para que a resolução funcione.`,
      );
      return;
    }

    // Puxa TODOS os mapeamentos LID→pn em lote, uma só paginação.
    const mappings = await listWahaLidMappings(refs);
    if (mappings.length === 0) {
      this.logger.log(`Resolução de LIDs (${connection.id}): a WAHA devolveu 0 mapeamentos LID→telefone.`);
      return;
    }

    // Monta índice por dígitos do LID (que é como os chats guardam o `phone` quando
    // o endereço era `@lid` e não foi resolvido na hora do inbound).
    const lidDigitsToPhone = new Map<string, string>();
    for (const m of mappings) {
      const lidDigits = m.lid.replace(/\D/g, '');
      const pnDigits = m.pn.replace(/\D/g, '');
      if (lidDigits && pnDigits) lidDigitsToPhone.set(lidDigits, pnDigits);
    }

    // Candidatos: chats desta connection cujo `phone` atual é potencialmente um LID.
    // Critério conservador: dígitos entre 14 e 20 (telefones reais têm no máximo 15,
    // LIDs costumam ter 14-15 com overshoot possível). Checagem decisiva é bater
    // com um LID do mapa.
    const candidates = await this.prisma.whatsappChat.findMany({
      where: { connection_id: connection.id },
      select: { id: true, phone: true },
    });

    let updated = 0;
    for (const chat of candidates) {
      const phoneDigits = (chat.phone || '').replace(/\D/g, '');
      if (!phoneDigits) continue;
      const realPhone = lidDigitsToPhone.get(phoneDigits);
      if (!realPhone) continue; // o `phone` atual não bate com nenhum LID conhecido
      if (realPhone === phoneDigits) continue; // já é o número certo
      await this.prisma.whatsappChat.update({
        where: { id: chat.id },
        data: { phone: realPhone },
      });
      updated += 1;
    }

    if (updated > 0) {
      this.logger.log(`Resolução de LIDs (${connection.id}): ${updated} chat(s) tiveram o phone atualizado do LID para o telefone real vindo da WAHA.`);
    } else {
      this.logger.log(`Resolução de LIDs (${connection.id}): nenhum chat precisou de atualização (já estavam com telefone real ou sem bater com LID conhecido).`);
    }
  }

  private async refs(connection: Pick<Connection, 'id' | 'config' | 'secret_id'>): Promise<WahaRefs | null> {
    const config = (connection.config ?? {}) as Record<string, unknown>;
    const legacyApiKey = connection.secret_id
      ? (await this.secrets.accessorFor(connection.secret_id).get('api_key').catch(() => null)) ?? ''
      : '';
    const runtime = resolveWahaRuntime(config, legacyApiKey);
    if (!runtime) return null;
    return { apiUrl: runtime.apiUrl, apiKey: runtime.apiKey, session: `iastudio-${connection.id}` };
  }
}
