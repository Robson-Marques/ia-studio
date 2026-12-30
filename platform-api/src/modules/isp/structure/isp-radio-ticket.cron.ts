import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConnectionStatus } from '@prisma/client';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { processorsEnabled } from '../../automation/worker/processors.gate';
import { IspRadioTicketService } from './isp-radio-ticket.service';

@Injectable()
export class IspRadioTicketCron implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(IspRadioTicketCron.name);
  private startup?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly connections: ConnectionsRepository, private readonly tickets: IspRadioTicketService) {}

  onApplicationBootstrap() {
    if (processorsEnabled()) {
      this.startup = setTimeout(() => { void this.tick(); }, 10000);
      this.startup.unref();
    }
  }
  onModuleDestroy() { if (this.startup) clearTimeout(this.startup); }

  @Cron(CronExpression.EVERY_MINUTE)
  async tick() {
    if (!processorsEnabled() || this.running) return;
    this.running = true;
    try {
      const connections = await this.connections.findAll({ providerKey: 'uisp', status: ConnectionStatus.ACTIVE });
      for (const connection of connections) {
        try { await this.tickets.process(connection.id); }
        catch { this.logger.warn('Falha no processamento de chamados IXC da conexão ' + connection.id + '.'); }
      }
    } catch { this.logger.warn('Não foi possível listar conexões UISP para chamados IXC.'); }
    finally { this.running = false; }
  }
}
