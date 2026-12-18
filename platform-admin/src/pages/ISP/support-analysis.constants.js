export const SUPPORT_CATEGORY = {
  CANCELAMENTO: 'Cancelamento',
  RETIRADA_MATERIAL: 'Retirada de material',
  SINCRONIZACAO: 'Sincronização',
  SUPORTE: 'Suporte',
  OUTROS: 'Outros assuntos',
};

export const REPORT_STATUS = {
  QUEUED: { label: 'Na fila', tone: 'neutral' },
  RUNNING: { label: 'Em andamento', tone: 'info' },
  COMPLETED: { label: 'Concluído', tone: 'success' },
  FAILED: { label: 'Falhou', tone: 'danger' },
};

export function monthLabel(month) {
  return new Date(2026, Number(month) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

export function formatSubjectName(value) {
  const text = String(value || '').trim().replace(/\s+/g, ' ');
  if (!text) return '';
  if (text === text.toLocaleUpperCase('pt-BR')) {
    return text.charAt(0) + text.slice(1).toLocaleLowerCase('pt-BR');
  }
  return text;
}

export function formatDate(value) {
  if (!value) return 'Data não registrada';
  const text = String(value);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[1]}/${br[2]}/${br[3]}` : text;
}

export function formatInteger(value) {
  return Number(value || 0).toLocaleString('pt-BR');
}
