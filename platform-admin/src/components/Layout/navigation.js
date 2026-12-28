// Navegação declarativa do painel: menu, breadcrumbs e rotas sem moldura.

// Cada item declara ícone do design system, rota e, quando necessário, permissão.
// `perm` pode ser uma chave ou uma lista com semântica OR.
export const NAV = [
  { label: 'Dashboard', icon: 'dashboard', path: '/' },
  {
    label: 'Conversas',
    icon: 'messages',
    path: '/conversas',
    perm: [
      'comm.whatsapp.view.assigned',
      'comm.whatsapp.view.unassigned',
      'comm.whatsapp.view.team',
      'comm.whatsapp.view.all',
      'comm.connectchat.read',
    ],
  },
  // Equipes e Filas são GERAIS (atendimento, não só WhatsApp) — os dados já são
  // neutros (AttendanceTeam/AttendanceQueue). Ficam no topo, fora do grupo WhatsApp.
  { label: 'Equipes e Filas', icon: 'list', path: '/whatsapp/equipes', perm: 'comm.whatsapp.teams.read' },
  {
    label: 'IA Studio',
    icon: 'spark',
    children: [
      { label: 'Configurações da IA', icon: 'bot', path: '/ia/agentes', perm: 'ai.agents.read' },
      { label: 'Conhecimento', icon: 'book', path: '/ia/conhecimento', perm: 'ai.knowledge.read' },
    ],
  },
  {
    label: 'ISP (Provedores)',
    icon: 'network',
    children: [
      { label: 'Incidentes', icon: 'radio', path: '/isp/incidentes', perm: 'isp.incidents.read' },
      { label: 'Análise estrutural', icon: 'network', path: '/isp/analise-estrutural', perm: 'isp.incidents.read' },
      { label: 'Abertura de chamado', icon: 'ticket', path: '/isp/abertura-chamado', perm: 'isp.incidents.read' },
      { label: 'Análise de suporte', icon: 'activity', path: '/isp/analise-suporte', perm: 'isp.support-analysis.read' },
    ],
  },
  {
    label: 'Automação',
    icon: 'workflow',
    children: [
      { label: 'Fluxos', icon: 'git-branch', path: '/automacao/fluxos', perm: 'automation.workflows.read' },
      { label: 'Agendamentos', icon: 'calendar', path: '/automacao/agendamentos', perm: 'automation.workflows.read' },
      { label: 'Templates', icon: 'file', path: '/automacao/templates', perm: 'automation.templates.read' },
      {
        label: 'Monitoramento',
        icon: 'activity',
        path: '/automacao/monitoramento',
        perm: ['automation.executions.read', 'automation.events.read', 'automation.notifications.read'],
      },
    ],
  },
  {
    label: 'WhatsApp',
    icon: 'message',
    children: [
      { label: 'Templates', icon: 'file', path: '/whatsapp/templates', perm: 'comm.whatsapp.templates.read' },
      { label: 'Números', icon: 'phone', path: '/whatsapp/numeros', perm: 'comm.whatsapp.numbers.read' },
    ],
  },
  {
    label: 'Integrações',
    icon: 'grid',
    children: [
      { label: 'Conexões', icon: 'plug', path: '/integracoes/conexoes', perm: 'integrations.connections.read' },
      { label: 'Cofre de segredos', icon: 'lock', path: '/integracoes/segredos', perm: 'integrations.secrets.read' },
    ],
  },
  {
    label: 'Desenvolvedor',
    icon: 'terminal',
    children: [
      { label: 'Bancada de testes', icon: 'code', path: '/desenvolvedor/bancada', perm: 'devtools.use' },
      {
        label: 'Memória e MCP',
        icon: 'settings',
        path: '/ia/ajustes?tab=memoria',
        perm: ['ai.memory.read', 'ai.tools.read'],
      },
      { label: 'Chaves de API', icon: 'key', path: '/desenvolvedor/api-keys', perm: 'developer.apikeys.read' },
    ],
  },
  {
    label: 'Configurações',
    icon: 'settings',
    children: [
      { label: 'Pessoas e convites', icon: 'users', path: '/usuarios', perm: 'core.users.read' },
      { label: 'Perfis de acesso', icon: 'shield', path: '/perfis', perm: 'core.profiles.read' },
      { label: 'Auditoria', icon: 'history', path: '/auditoria', perm: 'core.audit.read' },
      {
        label: 'Administração da instalação',
        icon: 'settings',
        path: '/administracao/instalacao',
        perm: 'system.maintain',
      },
    ],
  },
];

// Rotas fixas; rotas com parâmetros ficam em BREADCRUMB_PATTERNS.
const BREADCRUMBS = {
  '/': 'Dashboard',
  '/conversas': 'Conversas',
  '/usuarios': 'Configurações / Pessoas e convites',
  '/perfis': 'Configurações / Perfis de acesso',
  '/auditoria': 'Configurações / Auditoria',
  '/administracao/instalacao': 'Configurações / Administração da instalação',
  '/conta/senha': 'Configurações / Trocar senha',
  '/integracoes/conexoes': 'Integrações / Conexões',
  '/integracoes/segredos': 'Integrações / Cofre de segredos',
  '/whatsapp/conversas': 'WhatsApp / Conversas',
  '/whatsapp/templates': 'WhatsApp / Templates',
  '/whatsapp/equipes': 'Equipes e Filas',
  '/whatsapp/numeros': 'WhatsApp / Números',
  '/connectchat/conversas': 'ConnectChat / Conversas',
  '/isp/abertura-chamado': 'ISP / Abertura de chamado',
  '/isp/incidentes': 'ISP / Incidentes',
  '/isp/analise-estrutural': 'ISP / Análise estrutural',
  '/isp/analise-suporte': 'ISP / Análise de suporte',
  '/whatsapp/atendimento-ia': 'IA Studio / Atendimento por IA',
  '/automacao/fluxos': 'Automação / Fluxos',
  '/automacao/agendamentos': 'Automação / Agendamentos',
  '/automacao/templates': 'Automação / Templates',
  '/automacao/monitoramento': 'Automação / Monitoramento',
  '/ia/agentes': 'IA Studio / Configurações da IA',
  '/ia/conhecimento': 'IA Studio / Conhecimento',
  '/ia/aprovacoes': 'IA Studio / Pendências',
  '/ia/analise': 'IA Studio / Análise de atendimento',
  '/ia/ajustes': 'IA Studio / Ajustes gerais',
  '/desenvolvedor/bancada': 'Desenvolvedor / Bancada de testes',
  '/desenvolvedor/api-keys': 'Desenvolvedor / Chaves de API',
};

// Coloque padrões mais específicos antes dos genéricos: o primeiro que casar vence.
const BREADCRUMB_PATTERNS = [
  [/^\/ia\/ferramentas\/tool\/nova$/, 'IA Studio / Habilidades / Nova'],
  [/^\/ia\/ferramentas\/tool\/[^/]+\/editar$/, 'IA Studio / Habilidades / Editar'],
  [/^\/ia\/memoria\/perfis\/nova$/, 'IA Studio / Memória / Novo perfil'],
  [/^\/ia\/memoria\/perfis\/[^/]+\/editar$/, 'IA Studio / Memória / Editar perfil'],
  [/^\/ia\/memoria\/[^/]+$/, 'IA Studio / Memória / Entradas'],
  [/^\/ia\/aprovacoes\/politicas\/nova$/, 'IA Studio / Pendências / Nova política'],
  [/^\/ia\/aprovacoes\/[^/]+$/, 'IA Studio / Pendências / Detalhe'],
  [/^\/isp\/incidentes\/novo$/, 'ISP / Incidentes / Novo'],
  [/^\/isp\/incidentes\/[^/]+$/, 'ISP / Incidentes / Detalhe'],
  [/^\/ia\/agentes\/nova$/, 'IA Studio / Configurações da IA'],
  [/^\/ia\/agentes\/importar$/, 'IA Studio / Configurações da IA'],
  [/^\/ia\/agentes\/[^/]+$/, 'IA Studio / Configurações da IA'],
  [/^\/ia\/conhecimento\/nova$/, 'IA Studio / Conhecimento / Nova base'],
  [/^\/ia\/conhecimento\/[^/]+\/documentos\/novo$/, 'IA Studio / Conhecimento / Novo documento'],
  [/^\/ia\/conhecimento\/[^/]+$/, 'IA Studio / Conhecimento / Base'],
  [/^\/perfis\/novo$/, 'Configurações / Perfis de acesso / Novo'],
  [/^\/perfis\/[^/]+$/, 'Configurações / Perfis de acesso / Detalhe'],
  [/^\/integracoes\/conexoes\/nova$/, 'Integrações / Conexões / Nova'],
  [/^\/integracoes\/conexoes\/[^/]+\/editar$/, 'Integrações / Conexões / Editar'],
  [/^\/integracoes\/conexoes\/[^/]+$/, 'Integrações / Conexões / Detalhe'],
  [/^\/whatsapp\/templates\/novo$/, 'WhatsApp / Templates / Novo'],
  [/^\/whatsapp\/equipes\/nova$/, 'Equipes e Filas / Nova equipe'],
  [/^\/whatsapp\/equipes\/[^/]+$/, 'Equipes e Filas / Equipe'],
  [/^\/whatsapp\/filas\/nova$/, 'Equipes e Filas / Nova fila'],
  [/^\/whatsapp\/filas\/[^/]+$/, 'Equipes e Filas / Fila'],
  [/^\/automacao\/fluxos\/novo$/, 'Automação / Fluxos / Novo'],
  [/^\/automacao\/fluxos\/importar$/, 'Automação / Fluxos / Importar'],
  [/^\/automacao\/fluxos\/[^/]+\/lista$/, 'Automação / Fluxos / Passos'],
  [/^\/automacao\/fluxos\/[^/]+/, 'Automação / Fluxos / Editor'],
  [/^\/automacao\/execucoes\/[^/]+$/, 'Automação / Execuções / Detalhe'],
  [/^\/automacao\/calendarios\/novo$/, 'Automação / Agendamentos / Novo calendário'],
  [/^\/automacao\/calendarios\/[^/]+$/, 'Automação / Agendamentos / Calendário'],
  [/^\/automacao\/templates\/novo$/, 'Automação / Templates / Novo'],
  [/^\/automacao\/templates\/[^/]+$/, 'Automação / Templates / Editar'],
];

// Usa os mesmos rótulos para links ancestrais; o último crumb representa a rota atual.
// Rotas com rolagem e layout próprios ocupam toda a área do AppShell.
export const FULL_BLEED_PATHS = ['/conversas', '/whatsapp/conversas', '/connectchat/conversas'];

function resolveCrumb(pathname) {
  if (BREADCRUMBS[pathname]) return BREADCRUMBS[pathname];
  const hit = BREADCRUMB_PATTERNS.find(([re]) => re.test(pathname));
  return hit ? hit[1] : 'IA Studio';
}

export function buildBreadcrumb(pathname) {
  const labels = resolveCrumb(pathname).split(' / ');
  const segs = pathname.split('/').filter(Boolean);
  const prefixes = segs.map((_, i) => `/${segs.slice(0, i + 1).join('/')}`);

  return labels.map((label, i) => {
    if (i === labels.length - 1) return { label };
    const alvo = labels.slice(0, i + 1).join(' / ');
    for (let p = prefixes.length - 1; p >= 0; p -= 1) {
      if (prefixes[p] === pathname) continue;
      if (resolveCrumb(prefixes[p]) === alvo) return { label, href: prefixes[p] };
    }
    return { label };
  });
}
