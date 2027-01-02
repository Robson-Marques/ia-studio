import { createHash } from 'crypto';
import { sanitizeIxcText } from '../support-analysis/support-analysis.sanitizer';

export type OsSnapshot = {
  status: string; message: string; response: string; solution: string;
  diagnosis: string; closedAt: string; closed: boolean;
};

const clean = (value: unknown, limit: number) =>
  typeof value === 'string' ? sanitizeIxcText(value).replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email removido]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP removido]')
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[documento removido]')
    .replace(/\r/g, '').trim().slice(-limit) : '';

export function osSnapshot(row: Record<string, unknown>, closed: boolean): OsSnapshot {
  return {
    status: clean(row.status, 20), message: clean(row.mensagem, 12000),
    response: clean(row.mensagem_resposta, 6000), solution: clean(row.solucao, 6000),
    diagnosis: clean(row.diagnostico ?? row.descricao_diagnostico, 2000),
    closedAt: closed ? clean(row.data_fechamento ?? row.data_final, 50) : '', closed,
  };
}

export function snapshotHash(snapshot: OsSnapshot): string {
  return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
}

export type OsAiSummary = { resumo: string; relevante: boolean; intervencao: 'sim' | 'nao' | 'nao_informada' };
export function parseOsAiSummary(text: string): OsAiSummary {
  const raw = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const value = JSON.parse(raw) as Record<string, unknown>;
  if (typeof value.resumo !== 'string' || !value.resumo.trim() || typeof value.relevante !== 'boolean' ||
      !['sim', 'nao', 'nao_informada'].includes(String(value.intervencao)))
    throw new Error('A IA retornou um resumo inválido.');
  return { resumo: clean(value.resumo, 450).replace(/\s+/g, ' '), relevante: value.relevante,
    intervencao: value.intervencao as OsAiSummary['intervencao'] };
}

export function changedEvidence(current: string, previous: string): string[] {
  const prior = new Set(previous.split('\n').filter(l => l.startsWith('Evidência: ')));
  const lines = current.split('\n');
  return lines.flatMap((line, i) => {
    if (!line.startsWith('Evidência: ') || prior.has(line)) return [];
    const name = lines[i - 2];
    const device = name && name.length < 100 && !name.includes(' | ') && !name.includes(':') ? clean(name, 100) : '';
    return [clean((device ? device + ' · ' : '') + line, 450)];
  }).slice(-3);
}

export function followupBody(osId: string, site: string, closed: boolean, summary: OsAiSummary, evidence: string[] = []): string {
  const title = (closed ? '🟢 OS IXC #' + osId + ' finalizada' : '🟠 OS IXC #' + osId + ' pendente · atualização') +
    (site ? ' · ' + site : '');
  const intervention = summary.intervencao === 'sim' ? 'Intervenção registrada.' :
    summary.intervencao === 'nao' ? 'Sem intervenção, conforme registro.' : '';
  return [title, summary.resumo, ...evidence, intervention].filter(Boolean).join('\n');
}
