import type { RadioLatency } from './uisp-telemetry';
import { diagnosticEvidence, type Diagnostic } from './uisp-telemetry';

export const SUMMARY_MS = 60 * 60 * 1000;
export type AlertWatch = {
  communication_active: boolean; latency_active: boolean; high_count: number; low_count: number;
  high_started_at: Date | null; last_sample_at: Date | null; last_latency_ms: number | null; current_kind: string | null;
  blocked_until_clear: boolean;
};

export function advanceAlertWatch(old: AlertWatch | undefined, state: string, samples: RadioLatency[], at: Date): AlertWatch {
  const w: AlertWatch = old ? { ...old } : { communication_active: false, latency_active: false,
    high_count: 0, low_count: 0, high_started_at: null, last_sample_at: null, last_latency_ms: null,
    current_kind: null, blocked_until_clear: false };
  const newest = samples.reduce((max, s) => Math.max(max, Date.parse(s.at) || 0), 0);
  const freshSamples = at.getTime() - newest <= 300000 ? samples : [];
  for (const sample of freshSamples) {
    const time = Date.parse(sample.at);
    if (!Number.isFinite(time) || time > at.getTime() + 30000 || time < at.getTime() - 900000 ||
      (w.last_sample_at && time <= w.last_sample_at.getTime()) || !Number.isFinite(sample.ms) || sample.ms < 0) continue;
    if (w.last_sample_at && time - w.last_sample_at.getTime() > 300000) {
      w.high_count = 0; w.low_count = 0; w.high_started_at = null;
    }
    if (sample.ms >= 100) {
      if (!w.high_count) w.high_started_at = new Date(time);
      w.high_count++; w.low_count = 0;
      if (w.high_count >= 3 && w.high_started_at && time - w.high_started_at.getTime() >= 120000) w.latency_active = true;
    } else if (sample.ms <= 70) {
      w.low_count++; w.high_count = 0; w.high_started_at = null;
      if (w.low_count >= 2) w.latency_active = false;
    } else {
      w.high_count = 0; w.low_count = 0; w.high_started_at = null;
    }
    w.last_sample_at = new Date(time);
    w.last_latency_ms = sample.ms;
  }
  if (state === 'offline') w.communication_active = true;
  if (state === 'online') w.communication_active = false;
  if (w.blocked_until_clear) {
    if (state === 'online' && !w.latency_active) w.blocked_until_clear = false;
    w.current_kind = null;
    return w;
  }
  // A classificação inicial permanece enquanto houver uma condição ativa.
  if (w.communication_active || w.latency_active) {
    const recentLatency = w.latency_active && w.last_sample_at &&
      at.getTime() - w.last_sample_at.getTime() <= 300000;
    w.current_kind = old?.current_kind ?? (recentLatency ? 'LATENCY' : 'COMMUNICATION');
  } else w.current_kind = null;
  return w;
}

export function alertEpisodeMessage(name: string, kind: string, first: Date, count: number, active: boolean,
  detail?: string | null, cycle?: { down: Date; up?: Date }) {
  const label: Record<string, string> = {
    LATENCY: 'Latência elevada', COMMUNICATION: 'Perda de comunicação',
    RESTART: 'Reinício detectado pelo uptime', ETHERNET_DEGRADED: 'Redução de velocidade Ethernet',
    ETHERNET_RECOVERED: 'Recuperação de velocidade Ethernet', POWER_CHANGED: 'Alteração de alimentação',
  };
  const date = first.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const instantaneous = kind !== 'LATENCY' && kind !== 'COMMUNICATION';
  const stamp = (d: Date) => d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const seconds = cycle?.up ? Math.max(0, Math.floor((cycle.up.getTime() - cycle.down.getTime()) / 1000)) : null;
  const heading = cycle ? [
    (kind === 'LATENCY' ? 'Latência elevada detectada em ' : 'Queda detectada em ') + stamp(cycle.down),
    ...(cycle.up && seconds != null ? ['Normalização detectada em ' + stamp(cycle.up),
      'Duração observada: ' + Math.floor(seconds / 3600) + 'h ' + Math.floor(seconds % 3600 / 60) + 'min ' + seconds % 60 + 's'] : []),
  ].join(' | ') : [label[kind] ?? kind, 'Primeiro registro: ' + date,
    instantaneous ? 'Estado: registrado' : active ? 'Estado: ativo' : 'Estado: normalizado'].join(' | ');
  const countText = count > 0 ? 'Este incidente já aconteceu ' + count + (count === 1 ? ' vez.' : ' vezes.') : null;
  return [name, heading, [detail, countText].filter(Boolean).join(' | ')].filter(Boolean).join('\n');
}

export function alertEvidence(kind: string, phase: 'DOWN' | 'UP', w: AlertWatch, d: Diagnostic | undefined, at: Date): string {
  const parts: string[] = [];
  if (kind === 'COMMUNICATION') parts.push(phase === 'DOWN' ? 'UISP offline' : 'UISP offline → online');
  if (kind === 'LATENCY') {
    if (phase === 'DOWN' && w.last_latency_ms != null && w.high_started_at && w.last_sample_at &&
      at.getTime() - w.last_sample_at.getTime() <= 300000)
      parts.push('ping ' + w.last_latency_ms + ' ms, ' + w.high_count + ' amostras elevadas desde ' +
        w.high_started_at.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }));
    if (phase === 'UP' && w.last_latency_ms != null && w.last_sample_at && w.low_count >= 2 &&
      at.getTime() - w.last_sample_at.getTime() <= 300000)
      parts.push('ping normalizado em ' + w.last_latency_ms + ' ms');
  }
  parts.push(...diagnosticEvidence(d, phase, at).filter(p => !parts.some(q => q.startsWith('ping ') && p.startsWith('ping UISP '))));
  return parts.length ? 'Evidência: ' + parts.join(' · ') : '';
}

export function stripUnavailableLatency(text: string): string {
  if (!text.includes('Latência UISP indisponível no momento do registro.')) return text;
  return text.replace(/(?:\s*\|\s*|\s+)?Latência UISP indisponível no momento do registro\./g, '').trim();
}

// Ajusta apenas frases produzidas pelo detector antigo. Leituras históricas ausentes
// não podem ser reconstruídas a partir da telemetria atual.
export function repairLegacyEvidence(text: string): string {
  const restart = /uptime (?:anterior|atual):/i.test(text)
    ? 'Evidência: detector de uptime indicou reinício.'
    : 'Evidência: detector de uptime indicou reinício; leituras históricas não registradas neste evento.';
  return text.replace(/Oscilação de comunicação observada\./g, 'Evidência: UISP offline → online.')
    .replace(/Reinicialização provável pelo uptime\./g, restart)
    .replace(/Reinicialização provável \|/g, 'Reinício indicado pelo uptime |');
}

export function latencyEvidence(w: AlertWatch, at: Date): string | null {
  if (w.last_latency_ms == null || !w.last_sample_at || at.getTime() - w.last_sample_at.getTime() > 300000)
    return null;
  const time = w.last_sample_at.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  return 'Último ping UISP: ' + w.last_latency_ms + ' ms em ' + time +
    (w.latency_active ? ' (latência elevada sustentada).' :
      w.last_latency_ms >= 100 ? ' (amostra elevada isolada, causa inconclusiva).' : '.');
}
