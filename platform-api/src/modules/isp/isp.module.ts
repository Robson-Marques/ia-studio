// Solucao vertical ISP (Fase 6) — Manutencao/Incidentes + tools do agente ISP.
// "Nada de ISP no core": tudo mora aqui, no IxcProvider (Integration) e nas
// tools ISP (registradas no registry exportado pelo AiModule).
//
// Sem ciclo de modulo: IspModule importa AiModule (pega ToolRegistryService),
// mas o AiModule NUNCA importa o IspModule. As tools ISP se registram no mesmo
// registry das builtin (IspTools.onModuleInit) e sao semeadas no catalogo
// ai_tools pelo seed da Fase 5 (AiProvidersSeedService itera toolRegistry.all()).
// Ver README.md deste diretorio.
import { Module } from '@nestjs/common';
import { IntegrationModule } from '../integration/integration.module';
import { CommModule } from '../comm/comm.module';
import { AutomationModule } from '../automation/automation.module';
import { AiModule } from '../ai/ai.module';
import { SettingsModule } from '../core/settings/settings.module';

import { IspRepository } from './isp.repository';
import { IspConnectionResolver } from './isp-connection.resolver';
import { IspConnectivityService } from './isp-connectivity.service';
import { IspDiagnosisService } from './isp-diagnosis.service';
import { IncidentLookupService } from './incident-lookup.service';
import { IspDispatchService } from './isp-dispatch.service';
import { IspTeamAlertService } from './isp-team-alert.service';
import { IspIncidentsService } from './isp-incidents.service';
import { IspOutageDetectionCron } from './isp-outage-detection.cron';
import { IspTools } from './isp-tools';
import { IspController } from './isp.controller';
import { IspOsConfigRepository } from './isp-os-config.repository';
import { IspOsConfigService } from './isp-os-config.service';
import { IspOsConfigController } from './isp-os-config.controller';
import { IspPaymentLinkRepository } from './isp-payment-link.repository';
import { IspPaymentLinkService } from './isp-payment-link.service';
import { IspPaymentLinkController } from './isp-payment-link.controller';
import { SupportAnalysisRepository } from './support-analysis/support-analysis.repository';
import { SupportAnalysisReader } from './support-analysis/support-analysis.reader';
import { SupportAnalysisService } from './support-analysis/support-analysis.service';
import { SupportAnalysisController } from './support-analysis/support-analysis.controller';
import { SupportAnalysisProcessor } from './support-analysis/support-analysis.processor';
import { SupportAnalysisAiService } from './support-analysis/support-analysis.ai';
import { SupportAnalysisFinancialReader } from './support-analysis/support-analysis.financial-reader';
import { IspStructureService } from './structure/isp-structure.service';
import { IspStructureController } from './structure/isp-structure.controller';
import { IspRadioMonitorRepository } from './structure/isp-radio-monitor.repository';
import { IspRadioMonitorService } from './structure/isp-radio-monitor.service';
import { IspRadioMonitorCron } from './structure/isp-radio-monitor.cron';
import { IspStructureSyncService } from './structure/isp-structure-sync.service';
import { IspStructureSyncCron } from './structure/isp-structure-sync.cron';
import { IspRadioTicketService } from './structure/isp-radio-ticket.service';
import { IspRadioTicketCron } from './structure/isp-radio-ticket.cron';
import { IspWhatsappGroupService } from './structure/isp-whatsapp-group.service';
import { IspWhatsappGroupCron } from './structure/isp-whatsapp-group.cron';
import { IspRadioOsFollowupService } from './structure/isp-radio-os-followup.service';
import { IspRadioOsFollowupCron } from './structure/isp-radio-os-followup.cron';

@Module({
  imports: [IntegrationModule, CommModule, AutomationModule, AiModule, SettingsModule],
  controllers: [IspController, IspOsConfigController, IspPaymentLinkController, SupportAnalysisController, IspStructureController],
  providers: [
    IspRepository,
    IspStructureService,
    IspRadioMonitorRepository,
    IspRadioMonitorService,
    IspRadioMonitorCron,
    IspRadioTicketService,
    IspRadioTicketCron,
    IspRadioOsFollowupService,
    IspRadioOsFollowupCron,
    IspWhatsappGroupService,
    IspWhatsappGroupCron,
    IspStructureSyncService,
    IspStructureSyncCron,
    IspConnectionResolver,
    IspConnectivityService,
    IspDiagnosisService,
    IncidentLookupService,
    IspDispatchService,
    IspTeamAlertService,
    IspIncidentsService,
    IspOutageDetectionCron,
    IspTools,
    IspOsConfigRepository,
    IspOsConfigService,
    IspPaymentLinkRepository,
    IspPaymentLinkService,
    SupportAnalysisRepository,
    SupportAnalysisReader,
    SupportAnalysisService,
    SupportAnalysisAiService,
    SupportAnalysisFinancialReader,
    SupportAnalysisProcessor,
  ],
  // IncidentLookupService exportado pra futura reuso (nos de automacao ISP).
  // IspOsConfigService exportado pra Etapa 3 (a tool abrir_os usa a config).
  exports: [IncidentLookupService, IspOsConfigService],
})
export class IspModule {}
