import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { BrokerJob, IMessageBroker, MESSAGE_BROKER, QUEUES } from '../../../shared/broker/message-broker.interface';
import { processorsEnabled } from '../../automation/worker/processors.gate';
import { SupportAnalysisService } from './support-analysis.service';
import { SupportAnalysisJobData } from './support-analysis.types';

@Injectable()
export class SupportAnalysisProcessor implements OnModuleInit {
  constructor(
    @Inject(MESSAGE_BROKER) private readonly broker: IMessageBroker,
    private readonly service: SupportAnalysisService,
  ) {}

  onModuleInit() {
    if (!processorsEnabled()) return;
    this.broker.process(QUEUES.ISP_SUPPORT_ANALYSIS, (job: BrokerJob<SupportAnalysisJobData>) =>
      this.service.process(job.data.analysis_id), { concurrency: 1 });
  }
}
