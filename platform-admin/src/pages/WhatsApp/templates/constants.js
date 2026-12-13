// Constantes e helpers puros compartilhados pela página WhatsApp > Templates.
// Extraídos do Templates.jsx em v0.13.31 (separação de "o que é dado" vs "o
// que renderiza").

// Nota de qualidade da Meta (v0.10.75): boa/atenção/ruim.
export const QUALITY = {
  GREEN: { label: 'Boa', tone: 'success' },
  YELLOW: { label: 'Atenção', tone: 'warning' },
  RED: { label: 'Ruim', tone: 'danger' },
  UNKNOWN: { label: '—', tone: 'neutral' },
};

// Eventos do sistema (mesma fonte do gatilho de fluxo). O vínculo aqui é um
// MARCADOR local ("este template serve para tal acontecimento") — documentação,
// não um gatilho automático.
export const EVENTOS = [
  { value: 'ISP_INCIDENT_TEAM_ALERT', label: 'Alerta de incidente à equipe de plantão' },
  { value: 'whatsapp.inbound.message', label: 'Chegou uma mensagem de WhatsApp' },
  { value: 'ai.agent.run.completed', label: 'Um assistente terminou um atendimento' },
];

export const EVENTO_LABEL = Object.fromEntries(EVENTOS.map((e) => [e.value, e.label]));

// Template "vive na Meta" quando tem id de lá e não é rascunho/rejeitado.
export function isOnMeta(t) {
  return !!t.meta_template_id && ['APPROVED', 'PENDING', 'PAUSED', 'DISABLED'].includes(t.status);
}

// Rótulos na língua do usuário — a UI não mostra o enum da Meta.
export const CATEGORY_LABEL = {
  UTILITY: 'Utilidade',
  MARKETING: 'Divulgação',
  AUTHENTICATION: 'Código de acesso',
};

export const LANGUAGE_LABEL = {
  pt_BR: 'Português (BR)',
  en_US: 'Inglês (EUA)',
  es: 'Espanhol',
};
