import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { processorsEnabled } from '../../automation/worker/processors.gate';
import { IspWhatsappGroupService } from './isp-whatsapp-group.service';

@Injectable()
export class IspWhatsappGroupCron {
  private running = false;
  private readonly logger = new Logger(IspWhatsappGroupCron.name);
  constructor(private readonly groups: IspWhatsappGroupService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick() {
    if (!processorsEnabled() || this.running) return;
    this.running = true;
    try { await this.groups.process(); }
    catch { this.logger.warn('Falha no processamento de avisos WhatsApp de rede.'); }
    finally { this.running = false; }
  }
}
