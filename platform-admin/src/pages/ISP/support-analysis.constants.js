export const REPORT_STATUS = {
  QUEUED: { label: 'Na fila', tone: 'neutral' },
  RUNNING: { label: 'Em andamento', tone: 'info' },
  COMPLETED: { label: 'Concluído', tone: 'success' },
  FAILED: { label: 'Falhou', tone: 'danger' },
};

export const SUPPORT_ANALYSIS_STALE_AFTER_MS = 10 * 60 * 1000;

export function supportAnalysisIsStale(report, now = Date.now()) {
  if (!['QUEUED', 'RUNNING'].includes(report?.status)) return false;
  const updatedAt = Date.parse(report?.updated_at || '');
  return Number.isFinite(updatedAt) && now - updatedAt >= SUPPORT_ANALYSIS_STALE_AFTER_MS;
}

export function monthLabel(month, year = new Date().getFullYear()) {
  return new Date(Number(year), Number(month) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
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
  if (stage === 'QUEUED') return 0;
  if (stage === 'DISCOVER_SUBJECTS') return 2;
  if (stage === 'SUBJECT_SCAN' || stage === 'ORDER_SCAN' || stage === 'STRUCTURE_SCAN') return Math.max(3, Math.min(55, Math.round(3 + ratio * 52)));
  if (stage === 'CUSTOMER_HISTORY_SCAN') return Math.max(56, Math.min(70, Math.round(56 + ratio * 14)));
  if (stage === 'RELATED_ORDER_SCAN') return Math.max(70, Math.min(72, Math.round((70 + ratio * 2) * 10) / 10));
  if (stage === 'EVIDENCE_READY') return 72;
  if (stage === 'FINANCIAL_SCAN') return Math.max(73, Math.min(80, Math.round((73 + ratio * 7) * 10) / 10));
  if (stage === 'AI_ANALYSIS') return Math.max(81, Math.min(99, Math.round(81 + ratio * 18)));
  return report?.status === 'RUNNING' ? 3 : 0;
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
