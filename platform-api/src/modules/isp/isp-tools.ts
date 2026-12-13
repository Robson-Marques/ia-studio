// Tools do agente ISP (Fase 6 §2) — split por tool em v0.13.31 (um arquivo por
// tool em `tools/<key>.tool.ts`), seguindo a regra de coesão do Aquapark ("um
// arquivo responde uma pergunta").
//
// Cada tool recebe o container `IspToolDeps` (tools/_deps.ts) e registra no
// ToolRegistryService. Os helpers compartilhados (asString, scopeFromArgs,
// channelKey, connectionIdFor, documentLookupGuardFor) ficam em
// tools/_helpers.ts.
//
// Esta class fica APENAS como shell de injeção + boot:
// - NestJS injeta as 13 deps no constructor;
// - onModuleInit() monta o container e chama os 16 `register<Nome>(deps)`;
// - nada mais. Zero lógica de tool aqui.
//
// Semântica preservada 1:1 — abrir OS, encerrar OS, consultas, diagnóstico,
// desbloqueio, link de pagamento e handoff continuam idênticos. Só a
// organização mudou.
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ToolRegistryService } from '../ai/tools/tool-registry.service';
import { ConnectionsService } from '../integration/connections/connections.service';
import { WhatsappInboxService } from '../comm/whatsapp/whatsapp-inbox.service';
import { ConnectchatInboxService } from '../comm/connectchat/connectchat-inbox.service';
import { ChatAssignmentService } from '../comm/attendance/chat-assignment.service';
import { SettingsService } from '../core/settings/settings.service';
import { IspOsConfigService } from './isp-os-config.service';
import { IspPaymentLinkService } from './isp-payment-link.service';
import { IspConnectionResolver } from './isp-connection.resolver';
import { IspConnectivityService } from './isp-connectivity.service';
import { IspDiagnosisService } from './isp-diagnosis.service';
import { IncidentLookupService } from './incident-lookup.service';
import { IspIncidentsService } from './isp-incidents.service';
import { IspToolDeps } from './tools/_deps';
import { registerIdentificarCliente } from './tools/identificar-cliente.tool';
import { registerConsultarOsRecentes } from './tools/consultar-os-recentes.tool';
import { registerConsultarChamadosRecentes } from './tools/consultar-chamados-recentes.tool';
import { registerDiagnosticarConexao } from './tools/diagnosticar-conexao.tool';
import { registerConsultarDebitos } from './tools/consultar-debitos.tool';
import { registerConsultarContrato } from './tools/consultar-contrato.tool';
import { registerStatusConexao } from './tools/status-conexao.tool';
import { registerStatusRegiao } from './tools/status-regiao.tool';
import { registerSegundaViaBoleto } from './tools/segunda-via-boleto.tool';
import { registerGerarLinkPagamento } from './tools/gerar-link-pagamento.tool';
import { registerDesbloqueioConfianca } from './tools/desbloqueio-confianca.tool';
import { registerAbrirOs } from './tools/abrir-os.tool';
import { registerEncerrarOs } from './tools/encerrar-os.tool';
import { registerReiniciarConexao } from './tools/reiniciar-conexao.tool';
import { registerIdentificarTecnologia } from './tools/identificar-tecnologia.tool';
import { registerEncaminharParaFila } from './tools/encaminhar-para-fila.tool';

@Injectable()
export class IspTools implements OnModuleInit {
  private readonly logger = new Logger(IspTools.name);

  constructor(
    private readonly registry: ToolRegistryService,
    private readonly connections: ConnectionsService,
    private readonly resolver: IspConnectionResolver,
    private readonly connectivity: IspConnectivityService,
    private readonly diagnosis: IspDiagnosisService,
    private readonly lookup: IncidentLookupService,
    private readonly incidents: IspIncidentsService,
    private readonly whatsappInbox: WhatsappInboxService,
    private readonly connectchatInbox: ConnectchatInboxService,
    private readonly osConfig: IspOsConfigService,
    private readonly chatAssignment: ChatAssignmentService,
    private readonly settings: SettingsService,
    private readonly paymentLinks: IspPaymentLinkService,
  ) {}

  onModuleInit(): void {
    const deps: IspToolDeps = {
      logger: this.logger,
      registry: this.registry,
      connections: this.connections,
      resolver: this.resolver,
      connectivity: this.connectivity,
      diagnosis: this.diagnosis,
      lookup: this.lookup,
      incidents: this.incidents,
      whatsappInbox: this.whatsappInbox,
      connectchatInbox: this.connectchatInbox,
      osConfig: this.osConfig,
      chatAssignment: this.chatAssignment,
      settings: this.settings,
      paymentLinks: this.paymentLinks,
    };
    registerIdentificarCliente(deps);
    registerConsultarOsRecentes(deps);
    registerConsultarChamadosRecentes(deps);
    registerDiagnosticarConexao(deps);
    registerConsultarDebitos(deps);
    registerConsultarContrato(deps);
    registerStatusConexao(deps);
    registerStatusRegiao(deps);
    registerSegundaViaBoleto(deps);
    registerGerarLinkPagamento(deps);
    registerDesbloqueioConfianca(deps);
    registerAbrirOs(deps);
    registerEncerrarOs(deps);
    registerReiniciarConexao(deps);
    registerIdentificarTecnologia(deps);
    registerEncaminharParaFila(deps);
    this.logger.log('Tools ISP registradas no catálogo de ferramentas do agente.');
  }
}
