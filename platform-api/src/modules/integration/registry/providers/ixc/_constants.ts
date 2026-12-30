// Tabelas do IXC usadas pelo contrato canônico.
export const T = {
  cliente: 'cliente',
  contrato: 'cliente_contrato',
  areceber: 'fn_areceber',
  radusuarios: 'radusuarios',
  radacct: 'radacct',
  os: 'su_oss_chamado',
  osAssunto: 'su_oss_assunto',
  // O campo `setor` da OS referencia empresa_setor.id, não su_oss_setor.
  osSetor: 'empresa_setor',
  plano: 'vd_contratos',
  // O ticket usa su_ticket_setor; o setor da OS é empresa_setor.
  ticket: 'su_ticket',
  ticketSetor: 'su_ticket_setor',
} as const;
// Catálogo fechado: não permite montar uma rota IXC arbitrária.
export const OPERATIONS = [
  'cliente.dados',
  'cliente.identificacao',
  'cliente.por_telefone',
  'cliente.planos',
  'cliente.acesso',
  'cliente.desbloqueio',
  'financeiro.boleto_aberto',
  'financeiro.boleto_aberto_todos',
  'financeiro.historico',
  'financeiro.boleto_base64',
  'financeiro.boleto_pix',
  'conectividade.listar_com_status',
  'os.cadastrar',
  'os.listar_abertas',
  'os.listar_recentes',
  'os.encerrar',
  'os.analisar',
  'conexao.desconectar',
  'conexao.historico',
  'cliente.tecnologia',
  'atendimento.listar_chamados_recentes',
  'atendimento.listar_setor',
  'atendimento.listar_motivo_atendimento',
  'atendimento.estrutura_listar',
  'estrutura.listar',
  'ixc.listar',
  'ixc.inserir',
  'ixc.editar',
  'ixc.excluir',
] as const;
export type Operation = (typeof OPERATIONS)[number];
// Limites de paginação para consultas de escopo.
export const PAGE_SIZE = 500;
export const MAX_PAGES = 20;
// Estados considerados encerrados ao verificar duplicidade de OS.
export const OS_CLOSED_STATUS = new Set(['F', 'C', 'CA', 'RAG', 'X']);
