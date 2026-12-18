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

export function supportAnalysisProgress(report) {
  if (report?.status === 'COMPLETED') return 100;
  const ratio = report?.progress_total > 0
    ? Math.max(0, Math.min(1, Number(report.progress_current || 0) / Number(report.progress_total)))
    : 0;
  const stage = String(report?.stage || report?.status || '').toUpperCase();
  const detail = String(report?.progress_detail || '');
  let percent;

  if (stage === 'QUEUED') percent = 0;
  else if (stage === 'DISCOVER_SUBJECTS') percent = 2;
  else if (stage === 'SUBJECT_SCAN' || stage === 'ORDER_SCAN') percent = 5 + ratio * 45;
  else if (stage === 'CONTRACT_SCAN') percent = 52;
  else if (stage === 'CUSTOMER_HISTORY_SCAN') percent = 57;
  else if (stage === 'FINANCE_SCAN') percent = 62;
  else if (stage === 'AI_ANALYSIS') {
    const mergeProgress = detail.match(/Consolidação:\s*(\d+)\/(\d+)/i);
    if (mergeProgress) {
      const mergeRatio = Number(mergeProgress[2]) > 0
        ? Number(mergeProgress[1]) / Number(mergeProgress[2]) : 1;
      percent = 93 + Math.max(0, Math.min(1, mergeRatio)) * 6;
    } else if (/Preparando consolidação/i.test(detail)) percent = 93;
    else if (report?.progress_total > 0) percent = 65 + ratio * 27;
    else percent = 92;
  } else percent = report?.status === 'RUNNING' ? 5 : 0;

  return Math.max(0, Math.min(99, Math.round(percent)));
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
