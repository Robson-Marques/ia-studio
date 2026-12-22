export const DEFAULT_LOOKBACK_DAYS = 30;
export const SUPPORT_ANALYSIS_STALE_AFTER_MS = 10 * 60 * 1_000;

export const SUPPORT_ANALYSIS_DATE_FIELDS = [
  'data_abertura', 'data_fechamento', 'ultima_atualizacao',
  'data_hora_encaminhado', 'data_hora_assumido', 'data_hora_analise',
  'data_inicio', 'data_hora_execucao', 'data_final', 'data_reagendar',
  'data_agenda', 'data_agenda_final', 'data_reservada', 'data_prev_final',
  'data_prazo_limite',
] as const;
