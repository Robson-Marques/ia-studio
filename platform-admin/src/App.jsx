import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Spinner } from '@/components/ds';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import ProtectedRoute, { PermissionRoute } from './components/ProtectedRoute';
import Layout from './components/Layout/Layout';

// Eager: Login (porta de entrada) e Aviso (catch-all, minúsculo). O resto é
// carregado SOB DEMANDA (code-splitting) para encolher o bundle inicial — cada
// página vira um chunk que só baixa quando a rota é aberta. O Suspense do Layout
// mostra o spinner na área de conteúdo enquanto o chunk chega (a casca fica).
import Login from './pages/Login';
import Aviso from './pages/Aviso';

const AcceptInvite = React.lazy(() => import('./pages/AcceptInvite'));
const Dashboard = React.lazy(() => import('./pages/Dashboard'));
const ContaSenha = React.lazy(() => import('./pages/ContaSenha'));
const Usuarios = React.lazy(() => import('./pages/Usuarios'));
const PerfisAcesso = React.lazy(() => import('./pages/PerfisAcesso'));
const PerfilEditor = React.lazy(() => import('./pages/PerfilEditor'));
const Auditoria = React.lazy(() => import('./pages/Auditoria'));
const Conexoes = React.lazy(() => import('./pages/Integracoes/Conexoes'));
const ConexaoNova = React.lazy(() => import('./pages/Integracoes/ConexaoNova'));
const ConexaoDetalhe = React.lazy(() => import('./pages/Integracoes/ConexaoDetalhe'));
const ConexaoEditar = React.lazy(() => import('./pages/Integracoes/ConexaoEditar'));
const Segredos = React.lazy(() => import('./pages/Integracoes/Segredos'));
const Conversas = React.lazy(() => import('./pages/WhatsApp/Conversas'));
const Templates = React.lazy(() => import('./pages/WhatsApp/Templates'));
const TemplateNovo = React.lazy(() => import('./pages/WhatsApp/TemplateNovo'));
const EquipesFilas = React.lazy(() => import('./pages/Conversas/atendimento/EquipesFilas'));
const EquipeEditor = React.lazy(() => import('./pages/Conversas/atendimento/EquipeEditor'));
const FilaEditor = React.lazy(() => import('./pages/Conversas/atendimento/FilaEditor'));
const Numeros = React.lazy(() => import('./pages/WhatsApp/Numeros'));
const ConnectchatConversas = React.lazy(() => import('./pages/ConnectChat/Conversas'));
const ConversasHub = React.lazy(() => import('./pages/Conversas/Hub'));
const Fluxos = React.lazy(() => import('./pages/Automacao/Fluxos'));
const FluxoNovo = React.lazy(() => import('./pages/Automacao/FluxoNovo'));
const FluxoImportar = React.lazy(() => import('./pages/Automacao/FluxoImportar'));
const FluxoEditor = React.lazy(() => import('./pages/Automacao/FluxoEditor'));
const FluxoCanvas = React.lazy(() => import('./pages/Automacao/FluxoCanvas'));
const Agendamentos = React.lazy(() => import('./pages/Automacao/Agendamentos'));
const CalendarioEditor = React.lazy(() => import('./pages/Automacao/CalendarioEditor'));
const ExecucaoDetalhe = React.lazy(() => import('./pages/Automacao/ExecucaoDetalhe'));
const TemplatesAutomacao = React.lazy(() => import('./pages/Automacao/TemplatesAutomacao'));
const TemplateEditor = React.lazy(() => import('./pages/Automacao/TemplateEditor'));
const Monitoramento = React.lazy(() => import('./pages/Automacao/Monitoramento'));
const ConfiguracoesIA = React.lazy(() => import('./pages/IA/ConfiguracoesIA'));
const BasesConhecimento = React.lazy(() => import('./pages/IA/BasesConhecimento'));
const BaseConhecimentoEditor = React.lazy(() => import('./pages/IA/BaseConhecimentoEditor'));
const BaseConhecimentoDetalhe = React.lazy(() => import('./pages/IA/BaseConhecimentoDetalhe'));
const BaseDocumentoEditor = React.lazy(() => import('./pages/IA/BaseDocumentoEditor'));
const MemoriaEntradas = React.lazy(() => import('./pages/IA/MemoriaEntradas'));
const MemoriaPerfilEditor = React.lazy(() => import('./pages/IA/MemoriaPerfilEditor'));
const FerramentaEditor = React.lazy(() => import('./pages/IA/FerramentaEditor'));
const AjustesGerais = React.lazy(() => import('./pages/IA/AjustesGerais'));
const Aprovacoes = React.lazy(() => import('./pages/IA/Aprovacoes'));
const AprovacaoDetalhe = React.lazy(() => import('./pages/IA/AprovacaoDetalhe'));
const AprovacaoPoliticaEditor = React.lazy(() => import('./pages/IA/AprovacaoPoliticaEditor'));
const AnaliseAtendimento = React.lazy(() => import('./pages/IA/AnaliseAtendimento'));
const Incidentes = React.lazy(() => import('./pages/ISP/Incidentes'));
const IncidenteEditor = React.lazy(() => import('./pages/ISP/IncidenteEditor'));
const AberturaChamado = React.lazy(() => import('./pages/ISP/AberturaChamado'));
const AnaliseSuporte = React.lazy(() => import('./pages/ISP/AnaliseSuporte'));
const AnaliseEstrutural = React.lazy(() => import('./pages/ISP/AnaliseEstrutural'));
const ConsoleDev = React.lazy(() => import('./pages/Desenvolvedor/Console'));
const ApiKeys = React.lazy(() => import('./pages/Desenvolvedor/ApiKeys'));
const AdministracaoInstalacao = React.lazy(() => import('./pages/AdministracaoInstalacao'));

const WHATSAPP_VIEW_PERMS = [
  'comm.whatsapp.view.assigned',
  'comm.whatsapp.view.unassigned',
  'comm.whatsapp.view.team',
  'comm.whatsapp.view.all',
];

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh' }}><Spinner size="lg" /></div>}>
            <Routes>
              {/* Publicas */}
              <Route path="/login" element={<Login />} />
              <Route path="/convite/:token" element={<AcceptInvite />} />

              {/* Autenticadas */}
              <Route
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route path="/" element={<Dashboard />} />
                {/* Conversas — hub único dos canais (etapa 1a da unificação). As rotas
                    por canal (/whatsapp/conversas, /connectchat/conversas) seguem
                    existindo por baixo; o hub as reúne num só menu. */}
                <Route path="/conversas" element={<PermissionRoute perm={[...WHATSAPP_VIEW_PERMS, 'comm.connectchat.read']}><ConversasHub /></PermissionRoute>} />
                <Route path="/usuarios" element={<PermissionRoute perm="core.users.read"><Usuarios /></PermissionRoute>} />
                <Route path="/perfis" element={<PermissionRoute perm="core.profiles.read"><PerfisAcesso /></PermissionRoute>} />
                {/* `novo` antes de `:id` — senão a rota dinâmica trata "novo" como um id. */}
                <Route path="/perfis/novo" element={<PermissionRoute perm="core.profiles.write"><PerfilEditor /></PermissionRoute>} />
                <Route path="/perfis/:id" element={<PermissionRoute perm="core.profiles.read"><PerfilEditor /></PermissionRoute>} />
                <Route path="/auditoria" element={<PermissionRoute perm="core.audit.read"><Auditoria /></PermissionRoute>} />
                <Route path="/administracao/instalacao" element={<PermissionRoute perm="system.maintain"><AdministracaoInstalacao /></PermissionRoute>} />
                <Route path="/conta/senha" element={<ContaSenha />} />
                <Route path="/integracoes/conexoes" element={<PermissionRoute perm="integrations.connections.read"><Conexoes /></PermissionRoute>} />
                {/* `nova` antes de `:id` — senão a rota dinâmica casa primeiro e trata "nova" como um id. */}
                <Route path="/integracoes/conexoes/nova" element={<PermissionRoute perm="integrations.connections.write"><ConexaoNova /></PermissionRoute>} />
                <Route path="/integracoes/conexoes/:id" element={<PermissionRoute perm="integrations.connections.read"><ConexaoDetalhe /></PermissionRoute>} />
                <Route path="/integracoes/conexoes/:id/editar" element={<PermissionRoute perm="integrations.connections.write"><ConexaoEditar /></PermissionRoute>} />
                <Route path="/integracoes/segredos" element={<PermissionRoute perm="integrations.secrets.read"><Segredos /></PermissionRoute>} />
                <Route path="/whatsapp/conversas" element={<PermissionRoute perm={WHATSAPP_VIEW_PERMS}><Conversas /></PermissionRoute>} />
                <Route path="/whatsapp/templates" element={<PermissionRoute perm="comm.whatsapp.templates.read"><Templates /></PermissionRoute>} />
                <Route path="/whatsapp/templates/novo" element={<PermissionRoute perm="comm.whatsapp.templates.manage"><TemplateNovo /></PermissionRoute>} />
                <Route path="/whatsapp/templates/:id/editar" element={<PermissionRoute perm="comm.whatsapp.templates.manage"><TemplateNovo /></PermissionRoute>} />
                <Route path="/whatsapp/equipes" element={<PermissionRoute perm="comm.whatsapp.teams.read"><EquipesFilas /></PermissionRoute>} />
                {/* `nova` antes de `:id` — senão a rota dinâmica casa primeiro. */}
                <Route path="/whatsapp/equipes/nova" element={<PermissionRoute perm="comm.whatsapp.teams.manage"><EquipeEditor /></PermissionRoute>} />
                <Route path="/whatsapp/equipes/:id" element={<PermissionRoute perm="comm.whatsapp.teams.read"><EquipeEditor /></PermissionRoute>} />
                <Route path="/whatsapp/filas/nova" element={<PermissionRoute perm="comm.whatsapp.queues.manage"><FilaEditor /></PermissionRoute>} />
                <Route path="/whatsapp/filas/:id" element={<PermissionRoute perm="comm.whatsapp.queues.read"><FilaEditor /></PermissionRoute>} />
                <Route path="/whatsapp/numeros" element={<PermissionRoute perm="comm.whatsapp.numbers.read"><Numeros /></PermissionRoute>} />
                <Route path="/connectchat/conversas" element={<PermissionRoute perm="comm.connectchat.read"><ConnectchatConversas /></PermissionRoute>} />
                <Route path="/automacao/fluxos" element={<PermissionRoute perm="automation.workflows.read"><Fluxos /></PermissionRoute>} />
                {/* `novo` e `importar` vêm ANTES de `:id` — senão o React Router
                    casa a rota dinâmica primeiro e trata "novo" como um id. */}
                <Route path="/automacao/fluxos/novo" element={<PermissionRoute perm="automation.workflows.write"><FluxoNovo /></PermissionRoute>} />
                <Route path="/automacao/fluxos/importar" element={<PermissionRoute perm="automation.workflows.write"><FluxoImportar /></PermissionRoute>} />
                <Route path="/automacao/fluxos/:id" element={<PermissionRoute perm="automation.workflows.read"><FluxoCanvas /></PermissionRoute>} />
                <Route path="/automacao/fluxos/:id/lista" element={<PermissionRoute perm="automation.workflows.read"><FluxoEditor /></PermissionRoute>} />
                <Route path="/automacao/agendamentos" element={<PermissionRoute perm="automation.workflows.read"><Agendamentos /></PermissionRoute>} />
                <Route path="/automacao/calendarios/novo" element={<PermissionRoute perm="automation.calendars.manage"><CalendarioEditor /></PermissionRoute>} />
                <Route path="/automacao/calendarios/:id" element={<PermissionRoute perm="automation.workflows.read"><CalendarioEditor /></PermissionRoute>} />
                <Route path="/automacao/monitoramento" element={<PermissionRoute perm={['automation.executions.read', 'automation.events.read', 'automation.notifications.read']}><Monitoramento /></PermissionRoute>} />
                <Route path="/automacao/execucoes" element={<Navigate to="/automacao/monitoramento?tab=execucoes" replace />} />
                <Route path="/automacao/execucoes/:id" element={<PermissionRoute perm="automation.executions.read"><ExecucaoDetalhe /></PermissionRoute>} />
                <Route path="/automacao/templates" element={<PermissionRoute perm="automation.templates.read"><TemplatesAutomacao /></PermissionRoute>} />
                <Route path="/automacao/templates/novo" element={<PermissionRoute perm="automation.templates.write"><TemplateEditor /></PermissionRoute>} />
                <Route path="/automacao/templates/:id" element={<PermissionRoute perm="automation.templates.read"><TemplateEditor /></PermissionRoute>} />
                <Route path="/automacao/eventos" element={<Navigate to="/automacao/monitoramento?tab=eventos" replace />} />
                <Route path="/automacao/notificacoes" element={<Navigate to="/automacao/monitoramento?tab=notificacoes" replace />} />
                <Route path="/ia/agentes" element={<PermissionRoute perm="ai.agents.read"><ConfiguracoesIA /></PermissionRoute>} />
                <Route path="/ia/agentes/nova" element={<Navigate to="/ia/agentes" replace />} />
                <Route path="/ia/agentes/importar" element={<Navigate to="/ia/agentes" replace />} />
                {/* `read` (não `write`): a aba Testar vive aqui, e quem só tem
                    ai.agents.execute precisa alcançá-la. O Salvar é gateado por
                    can('ai.agents.write') dentro do editor. */}
                <Route path="/ia/agentes/:id" element={<Navigate to="/ia/agentes" replace />} />
                <Route path="/ia/conhecimento" element={<PermissionRoute perm="ai.knowledge.read"><BasesConhecimento /></PermissionRoute>} />
                <Route path="/ia/conhecimento/nova" element={<PermissionRoute perm="ai.knowledge.write"><BaseConhecimentoEditor /></PermissionRoute>} />
                <Route path="/ia/conhecimento/:id" element={<PermissionRoute perm="ai.knowledge.read"><BaseConhecimentoDetalhe /></PermissionRoute>} />
                <Route path="/ia/conhecimento/:id/documentos/novo" element={<PermissionRoute perm="ai.knowledge.write"><BaseDocumentoEditor /></PermissionRoute>} />
                <Route path="/ia/ajustes" element={<PermissionRoute perm={['ai.tools.read', 'ai.memory.read']}><AjustesGerais /></PermissionRoute>} />
                <Route path="/ia/ferramentas" element={<Navigate to="/ia/ajustes?tab=mcp" replace />} />
                <Route path="/ia/memoria" element={<Navigate to="/ia/ajustes?tab=memoria" replace />} />
                <Route path="/ia/memoria/perfis/nova" element={<PermissionRoute perm="ai.memory.write"><MemoriaPerfilEditor /></PermissionRoute>} />
                <Route path="/ia/memoria/perfis/:id/editar" element={<PermissionRoute perm="ai.memory.write"><MemoriaPerfilEditor /></PermissionRoute>} />
                <Route path="/ia/memoria/:id" element={<PermissionRoute perm="ai.memory.read"><MemoriaEntradas /></PermissionRoute>} />
                <Route path="/ia/ferramentas/tool/nova" element={<PermissionRoute perm="ai.tools.write"><FerramentaEditor /></PermissionRoute>} />
                <Route path="/ia/ferramentas/tool/:id/editar" element={<PermissionRoute perm="ai.tools.write"><FerramentaEditor /></PermissionRoute>} />
                <Route path="/ia/aprovacoes" element={<PermissionRoute perm="ai.approvals.read"><Aprovacoes /></PermissionRoute>} />
                <Route path="/ia/aprovacoes/politicas/nova" element={<PermissionRoute perm="ai.approvals.decide"><AprovacaoPoliticaEditor /></PermissionRoute>} />
                <Route path="/ia/aprovacoes/:id" element={<PermissionRoute perm="ai.approvals.read"><AprovacaoDetalhe /></PermissionRoute>} />
                <Route path="/ia/analise" element={<PermissionRoute perm="ai.analysis.read"><AnaliseAtendimento /></PermissionRoute>} />
                <Route path="/isp/incidentes" element={<PermissionRoute perm="isp.incidents.read"><Incidentes /></PermissionRoute>} />
                <Route path="/isp/incidentes/novo" element={<PermissionRoute perm="isp.incidents.write"><IncidenteEditor /></PermissionRoute>} />
                {/* `read`: a aba Afetados e as ações de ativar/disparar têm gate
                    próprio por permissão dentro da tela. */}
                <Route path="/isp/incidentes/:id" element={<PermissionRoute perm="isp.incidents.read"><IncidenteEditor /></PermissionRoute>} />
                <Route path="/isp/abertura-chamado" element={<PermissionRoute perm="isp.incidents.read"><AberturaChamado /></PermissionRoute>} />
                <Route path="/isp/analise-suporte" element={<PermissionRoute perm="isp.support-analysis.read"><AnaliseSuporte /></PermissionRoute>} />
                <Route path="/isp/analise-estrutural" element={<PermissionRoute perm="isp.incidents.read"><AnaliseEstrutural /></PermissionRoute>} />
                <Route path="/desenvolvedor/bancada" element={<PermissionRoute perm="devtools.use"><ConsoleDev /></PermissionRoute>} />
                <Route path="/desenvolvedor/api-keys" element={<PermissionRoute perm="developer.apikeys.read"><ApiKeys /></PermissionRoute>} />

                {/* Catch-all DENTRO da casca autenticada, de propósito: quem
                    digitou errado continua vendo menu e caminho de volta, e quem
                    não está logado cai no login (o ProtectedRoute acima resolve)
                    em vez de ver um 404 que não diz nada a um estranho. */}
                <Route path="*" element={<Aviso motivo="nao-encontrado" />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
