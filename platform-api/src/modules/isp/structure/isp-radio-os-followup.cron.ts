import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { processorsEnabled } from '../../automation/worker/processors.gate';
import { IspRadioOsFollowupService } from './isp-radio-os-followup.service';

@Injectable()
export class IspRadioOsFollowupCron {
  private running = false;
  private readonly logger = new Logger(IspRadioOsFollowupCron.name);
  constructor(private readonly db: PrismaService, private readonly followup: IspRadioOsFollowupService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async tick() {
    if (!processorsEnabled() || this.running) return;
    this.running = true;
    try {
      const configs = await this.db.ispStructureSyncConfig.findMany({ where: { enabled: true, tickets_enabled: true } });
      for (const config of configs) {
        try { await this.followup.process(config.uisp_id); }
        catch { this.logger.warn('Falha no acompanhamento de OS da conexão ' + config.uisp_id); }
      }
    } catch { this.logger.warn('Falha ao listar configurações de acompanhamento de OS.'); }
    finally { this.running = false; }
  }
}
