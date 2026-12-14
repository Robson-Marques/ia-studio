// Constantes visuais do grupo IA (labels/cores pt-BR).

export const DOC_STATUS = {
  PENDING:    { label: 'Pendente',     variant: 'gray' },
  PROCESSING: { label: 'Processando',  variant: 'yellow' },
  READY:      { label: 'Pronto',       variant: 'green' },
  FAILED:     { label: 'Falhou',       variant: 'red' },
};

export const APPROVAL_STATUS = {
  PENDING:  { label: 'Pendente',  variant: 'yellow' },
  APPROVED: { label: 'Aprovada',  variant: 'green' },
  REJECTED: { label: 'Rejeitada', variant: 'red' },
  EXPIRED:  { label: 'Expirada',  variant: 'gray' },
};

export const MEMORY_SCOPES = [
  { value: 'SESSION',  label: 'Sessão' },
  { value: 'CONTACT',  label: 'Contato' },
  { value: 'WORKFLOW', label: 'Fluxo' },
  { value: 'AGENT',    label: 'Agente' },
];

export const APPROVAL_TARGET_TYPES = [
  { value: 'TOOL',      label: 'Ferramenta' },
  { value: 'SQL_WRITE', label: 'Escrita em SQL' },
  { value: 'MASS_SEND', label: 'Envio em massa' },
  { value: 'COST',      label: 'Custo' },
  { value: 'ADMIN',     label: 'Ação administrativa' },
];

// Nome amigável da ação pendente (o usuário não deve ver a chave técnica crua).
// Compartilhado entre a fila (Aprovacoes) e o detalhe (AprovacaoDetalhe).
const TARGET_LABELS = {
  abrir_os: 'Abrir chamado',
  desbloqueio_confianca: 'Desbloqueio de confiança',
  enviar_whatsapp: 'Enviar WhatsApp',
  executar_sql: 'Executar SQL',
};

export function friendlyTarget(key) {
  return TARGET_LABELS[key] || key;
}

// `statusToTone` MUDOU DE CASA (v0.9.99): virou `src/lib/tone.js`, porque a
// família Automação também precisou dele — copiar seria duplicar helper, o
// anti-padrão que o CLAUDE.md proíbe. Importe de `../../lib/tone`.

export const MCP_TRANSPORTS = [
  { value: 'HTTP',  label: 'HTTP' },
  { value: 'SSE',   label: 'SSE' },
  { value: 'STDIO', label: 'STDIO (metadado)' },
];

export function formatDateTime(value) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  } catch { return String(value); }
}
