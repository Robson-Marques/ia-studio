import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConnectionStatus } from '@prisma/client';
import { ConnectionsRepository } from '../../integration/connections/connections.repository';
import { processorsEnabled } from '../../automation/worker/processors.gate';
import { IspRadioMonitorService } from './isp-radio-monitor.service';

@Injectable()
export class IspRadioMonitorCron implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(IspRadioMonitorCron.name);
  private startup?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly connections: ConnectionsRepository, private readonly monitor: IspRadioMonitorService) {}

  onApplicationBootstrap() {
    if (processorsEnabled()) {
      this.startup = setTimeout(() => { void this.tick(); }, 5000);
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
        try { await this.monitor.sync(connection.id); }
        catch { this.logger.warn(`Falha na coleta estrutural UISP da conexão ${connection.id}.`); }
      }
    } catch { this.logger.warn('Não foi possível listar conexões UISP para monitoramento.'); }
    finally { this.running = false; }
  }
}
