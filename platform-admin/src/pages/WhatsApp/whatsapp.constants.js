// Labels/cores pt-BR do domínio WhatsApp (status de atendimento, template,
// qualidade do número) — a UI nunca exibe enum cru.

export const ATTENDANCE_STATUS = {
  OPEN:        { label: 'Aberta',       variant: 'blue' },
  IN_PROGRESS: { label: 'Em andamento', variant: 'green' },
  CLOSED:      { label: 'Encerrada',    variant: 'gray' },
};

export const TEMPLATE_STATUS = {
  DRAFT:    { label: 'Rascunho',  variant: 'gray' },
  PENDING:  { label: 'Em análise', variant: 'yellow' },
  APPROVED: { label: 'Aprovado',  variant: 'green' },
  REJECTED: { label: 'Rejeitado', variant: 'red' },
  PAUSED:   { label: 'Pausado',   variant: 'yellow' },
  DISABLED: { label: 'Desativado', variant: 'gray' },
};

// Qualidade do número na Meta. Declara `variant` como os outros mapas daqui —
// quem traduz para o papel do DS é `statusToTone` (v0.10.9). Antes cravava
// `color: '#22c55e'` e afins: hex fixo, que no tema escuro perdia contraste e não
// acompanhava a troca de tema.
export const QUALITY = {
  GREEN:   { label: 'Alta',         variant: 'green' },
  YELLOW:  { label: 'Média',        variant: 'yellow' },
  RED:     { label: 'Baixa',        variant: 'red' },
  UNKNOWN: { label: 'Desconhecida', variant: 'gray' },
};

export const CHAT_TABS = [
  { id: 'mine',       label: 'Minhas',          perm: 'comm.whatsapp.view.assigned' },
  { id: 'unassigned', label: 'Aguardando',      perm: 'comm.whatsapp.view.unassigned' },
  { id: 'ia',         label: 'IA',              perm: 'comm.whatsapp.view.all' },
  { id: 'team',       label: 'Minha equipe',    perm: 'comm.whatsapp.view.team' },
  { id: 'all',        label: 'Todas',           perm: 'comm.whatsapp.view.all' },
];
