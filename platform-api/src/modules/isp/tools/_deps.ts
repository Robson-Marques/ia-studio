// Container de dependências que o IspTools injeta e cada tool consome. Em vez
// de 16 methods privados numa class de 900 linhas, cada tool é uma função
// register<Nome>(deps) que registra no ToolRegistryService.
import { Logger } from '@nestjs/common';
import { ToolRegistryService } from '../../ai/tools/tool-registry.service';
import { ConnectionsService } from '../../integration/connections/connections.service';
import { WhatsappInboxService } from '../../comm/whatsapp/whatsapp-inbox.service';
import { ConnectchatInboxService } from '../../comm/connectchat/connectchat-inbox.service';
import { ChatAssignmentService } from '../../comm/attendance/chat-assignment.service';
import { SettingsService } from '../../core/settings/settings.service';
import { IspOsConfigService } from '../isp-os-config.service';
import { IspPaymentLinkService } from '../isp-payment-link.service';
import { IspConnectionResolver } from '../isp-connection.resolver';
import { IspConnectivityService } from '../isp-connectivity.service';
import { IspDiagnosisService } from '../isp-diagnosis.service';
import { IncidentLookupService } from '../incident-lookup.service';
import { IspIncidentsService } from '../isp-incidents.service';

export interface IspToolDeps {
  logger: Logger;
  registry: ToolRegistryService;
  connections: ConnectionsService;
  resolver: IspConnectionResolver;
  connectivity: IspConnectivityService;
  diagnosis: IspDiagnosisService;
  lookup: IncidentLookupService;
  incidents: IspIncidentsService;
  whatsappInbox: WhatsappInboxService;
  connectchatInbox: ConnectchatInboxService;
  osConfig: IspOsConfigService;
  chatAssignment: ChatAssignmentService;
  settings: SettingsService;
  paymentLinks: IspPaymentLinkService;
}
