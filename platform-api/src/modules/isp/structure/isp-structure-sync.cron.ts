import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { processorsEnabled } from '../../automation/worker/processors.gate';
import { IspStructureSyncService } from './isp-structure-sync.service';

@Injectable()
export class IspStructureSyncCron {
  private readonly logger = new Logger(IspStructureSyncCron.name);
  private running = false;
  constructor(private readonly db: PrismaService, private readonly sync: IspStructureSyncService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async tick() {
    if (!processorsEnabled() || this.running) return;
    this.running = true;
    try {
      const configs = await this.db.ispStructureSyncConfig.findMany({ where: { enabled: true } });
      for (const config of configs) {
        try { await this.sync.sync(config.uisp_id, true); }
        catch { this.logger.warn('Falha na sincronização de estruturas da conexão ' + config.uisp_id); }
      }
    } catch { this.logger.warn('Não foi possível listar configurações de estruturas.'); }
    finally { this.running = false; }
  }
}
