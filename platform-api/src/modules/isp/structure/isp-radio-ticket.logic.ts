import { Diagnostic, diagnosticText, uptimeText } from './uisp-telemetry';
export type TicketRow = Record<string, unknown>;

export function ticketState(row: TicketRow): 'open' | 'closed' | 'unknown' {
  const final = String(row.finalizar_atendimento ?? '').trim().toUpperCase();
  const status = String(row.status ?? '').trim().toUpperCase();
  const support = String(row.su_status ?? '').trim().toUpperCase();
  if (final === 'S' || ['F', 'C'].includes(status) || support === 'S') return 'closed';
  if (status === 'T' && ['EP', 'N', ''].includes(support) && ['', 'N'].includes(final)) return 'open';
  return 'unknown';
}

export function eventMarker(incidentId: string, kind: 'DOWN' | 'UP') {
  return '[IASTUDIO-RADIO-EVENT:' + incidentId + ':' + kind + ']';
}

export function elapsed(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'min ' + s % 60 + 's';
}

function stamp(date: Date) {
  return date.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

export function legacyRadioEventText(
  incident: { id: string; device_name: string; site_name: string | null; opened_at: Date; resolved_at: Date | null; kind?: string; diagnostics?: unknown },
  kind: 'DOWN' | 'UP', previousUp: Date | null,
) {
  const lines: string[] = [];
  if (incident.kind === 'POP') lines.push('Site: ' + (incident.site_name ?? incident.device_name));
  else lines.push(incident.device_name,
    'Site: ' + (incident.site_name ?? 'Sem site associado'));
  if (kind === 'DOWN') {
    lines.push((previousUp ? 'Reincidência — offline detectado em ' : 'Offline detectado em ') + stamp(incident.opened_at));
    if (previousUp) lines.push('Tempo desde a normalização anterior: ' +
      elapsed((incident.opened_at.getTime() - previousUp.getTime()) / 1000));
  } else {
    if (!incident.resolved_at) throw new Error('Restabelecimento ainda não observado.');
    lines.push('Normalização detectada em ' + stamp(incident.resolved_at),
      'Queda detectada em ' + stamp(incident.opened_at),
      'Duração observada: ' + elapsed((incident.resolved_at.getTime() - incident.opened_at.getTime()) / 1000),
      'Atendimento permanece aberto para encerramento pela equipe.');
  }
  return lines.join('\n');
}

type RadioEvent = Parameters<typeof legacyRadioEventText>[0];
const openNote = 'Atendimento permanece aberto para encerramento pela equipe.';
const radioName = (i: RadioEvent) => i.device_name;
const downLine = (i: RadioEvent) => 'Queda detectada em ' + stamp(i.opened_at);
const details = (i: RadioEvent, phase: 'DOWN' | 'UP') => {
  const d = i.diagnostics as Diagnostic | null | undefined;
  return d && Array.isArray(d.path) ? diagnosticText(d, phase) : '';
};

export function radioEventText(incident: RadioEvent, kind: 'DOWN' | 'UP', previousUp: Date | null) {
  if (kind === 'UP') {
    if (!incident.resolved_at) throw new Error('Restabelecimento ainda não observado.');
    return ['Normalização detectada em ' + stamp(incident.resolved_at),
      'Duração observada: ' + elapsed((incident.resolved_at.getTime() - incident.opened_at.getTime()) / 1000),
      details(incident, 'UP'), openNote].filter(Boolean).join('\n');
  }
  return [radioName(incident), downLine(incident), details(incident, 'DOWN')].filter(Boolean).join('\n');
}

export function downTextCandidates(incident: RadioEvent, previous: Date | null) {
  return [radioEventText(incident, 'DOWN', previous), radioName(incident) + '\n' + downLine(incident),
    radioName(incident) + ' offline detectado em ' + stamp(incident.opened_at),
    legacyRadioEventText(incident, 'DOWN', previous)];
}

// O ciclo ocupa uma linha. As leituras e a conclusão ficam em linhas próprias.
// Somente trechos gerados para esta ocorrência são convertidos, preservando notas da equipe.
function lineForms(incident: RadioEvent) {
  const down = downLine(incident), before = details(incident, 'DOWN');
  const expandedDown = [down, before].filter(Boolean).join('\n');
  const compactDown = [down, before ? 'Antes: ' + before.split('\n').join(' · ') : ''].filter(Boolean).join('\n');
  if (!incident.resolved_at) return { expandedDown, compactDown };
  const online = radioEventText(incident, 'UP', null).split('\n').filter((s) => s !== openNote);
  const after = online.slice(2).join('\n');
  const expandedCycle = [expandedDown, ...online].join('\n');
  const afterLines = after.split('\n').filter(Boolean);
  const conclusion = (line: string) => /^(Oscilação de comunicação|Sem reinicialização|Reinicialização provável|Uptime inconclusivo|Uptime compatível|Latência elevada antes da perda:)/.test(line);
  const readings = afterLines.filter(line => !conclusion(line));
  const compactCycle = [[down, online[0], online[1]].join(' | '),
    ...(before ? ['Antes: ' + before.split('\n').join(' · ')] : []),
    ...(readings.length ? ['Após: ' + readings.join(' · ')] : []),
    ...afterLines.filter(conclusion)].join('\n');
  return { expandedDown, compactDown, expandedCycle, compactCycle };
}

function replaceLines(message: string, from: string, to: string) {
  if (from === to) return message;
  return ('\n' + message + '\n').replace('\n' + from + '\n', () => '\n' + to + '\n').slice(1, -1);
}

function previousDiagnosticText(incident: RadioEvent, phase: 'DOWN' | 'UP') {
  const d = incident.diagnostics as Diagnostic | null | undefined;
  if (!d || !Array.isArray(d.path)) return '';
  return diagnosticText(d, phase).split('\n').filter((line) => !line.startsWith('Amostra de ping UISP:') &&
    !line.startsWith('Latência elevada antes da perda:') && !line.startsWith('Uptime inconclusivo')).map((line) => {
    if (line.startsWith('Uptime anterior:') && d.before?.uptime != null) return 'Uptime anterior: ' + Math.floor(d.before.uptime) + ' s';
    if (line.startsWith('Uptime atual:') && d.after?.uptime != null) return 'Uptime atual: ' + Math.floor(d.after.uptime) + ' s';
    if (line === 'UISP: offline → online.') return 'Oscilação de comunicação observada.';
    if (line.startsWith('Evidência: uptime ') && line.includes('reinício identificado')) return 'Reinicialização provável pelo uptime.';
    if (line.startsWith('Sem reinicialização detectada')) return 'Uptime compatível com continuidade.';
    return line;
  }).join('\n');
}

// Formatos usados antes da separação das leituras. A correspondência inclui
// a queda e os dados exatos do incidente para preservar edições da equipe.
export function expandRadioLines(message: string, incident: RadioEvent) {
  const forms = lineForms(incident);
  const d = incident.diagnostics as Diagnostic | null | undefined;
  // Reconhece as duas redações antigas antes de formatar uma OS existente.
  if (d && Array.isArray(d.path) && incident.resolved_at && forms.expandedCycle) {
    const oldAfter = diagnosticText(d, 'UP').split('\n').filter(line =>
      !line.startsWith('Latência elevada antes da perda:'));
    const oldBefore = diagnosticText(d, 'DOWN');
    for (const wording of ['Uptime compatível com continuidade.',
      'Oscilação de comunicação observada, sem reinício detectado. Causa não confirmada.']) {
      const after = oldAfter.map(line => line.startsWith('Sem reinicialização detectada') ? wording : line).join('\n');
      const old = [downLine(incident), oldBefore, 'Normalização detectada em ' + stamp(incident.resolved_at),
        'Duração observada: ' + elapsed((incident.resolved_at.getTime() - incident.opened_at.getTime()) / 1000),
        after, openNote].filter(Boolean).join('\n');
      message = replaceLines(message, old, forms.expandedCycle);
    }
  }
  const oldBefore = previousDiagnosticText(incident, 'DOWN');
  const oldDown = [downLine(incident), oldBefore].filter(Boolean).join('\n');
  if (incident.resolved_at) {
    const oldUp = ['Normalização detectada em ' + stamp(incident.resolved_at),
      'Duração observada: ' + elapsed((incident.resolved_at.getTime() - incident.opened_at.getTime()) / 1000),
      previousDiagnosticText(incident, 'UP')].filter(Boolean).join('\n');
    if (forms.expandedCycle) message = replaceLines(message, oldDown + '\n' + oldUp, forms.expandedCycle);
  }
  if (oldBefore && oldDown !== forms.expandedDown) message = replaceLines(message, oldDown, forms.expandedDown);
  if (forms.compactCycle && forms.expandedCycle)
    message = replaceLines(message, forms.compactCycle, forms.expandedCycle);
  return replaceLines(message, forms.compactDown, forms.expandedDown);
}

export function compactRadioLines(message: string, incident: RadioEvent) {
  const forms = lineForms(incident);
  if (forms.expandedCycle && forms.compactCycle)
    message = replaceLines(message, forms.expandedCycle, forms.compactCycle);
  return replaceLines(message, forms.expandedDown, forms.compactDown);
}

// Reconstrói apenas o trecho gerado de um ciclo identificado. Versões antigas
// misturaram separadores e quebras de linha no mesmo bloco.
export function repairRadioLayout(message: string, incident: RadioEvent, completed?: number, replacementText?: string): string | null {
  if (!incident.resolved_at) return null;
  const down = downLine(incident);
  const normal = 'Normalização detectada em ' + stamp(incident.resolved_at);
  const duration = 'Duração observada: ' + elapsed((incident.resolved_at.getTime() - incident.opened_at.getTime()) / 1000);
  const start = message.indexOf(down);
  if (start < 0 || start > 0 && message[start - 1] !== '\n') return null;
  const before: string[] = [], after: string[] = [], conclusions: string[] = [];
  let phase: 'before' | 'after' = 'before', end = start + down.length, sawNormal = false, sawNote = false;
  let priorCount: number | undefined;
  while (end < message.length) {
    const separator = message.slice(end).match(/^(?:\r?\n| \| | · )/);
    if (!separator) break;
    const from = end + separator[0].length;
    const rest = message.slice(from);
    const next = rest.search(/\r?\n| \| | · /);
    const raw = (next < 0 ? rest : rest.slice(0, next)).trim();
    let token = raw;
    if (token.startsWith('Antes: ')) { phase = 'before'; token = token.slice(7); }
    else if (token.startsWith('Após: ')) { phase = 'after'; token = token.slice(6); }
    if (token === normal) { sawNormal = true; phase = 'after'; }
    else if (token === duration || token === down) { /* trecho repetido */ }
    else if (token === openNote) sawNote = true;
    else if (/^(Causa não confirmada\.|Uptime inconclusivo para determinar reinício\.)$/.test(token)) { /* conclusão antiga */ }
    else if (/^Este incidente já aconteceu (\d+) vez(?:es)?\.$/.test(token)) {
      priorCount = Number(token.match(/\d+/)![0]);
    }
    else if (/^(Oscilação de comunicação|Sem reinicialização|Reinicialização provável|Uptime compatível|Uptime inconclusivo|Latência elevada antes da perda:)/.test(token)) {
      const cleaned = /^(Oscilação de comunicação|Sem reinicialização|Uptime compatível)/.test(token)
        ? 'Oscilação de comunicação observada.' : token.replace(' Causa não confirmada.', '');
      if (!conclusions.includes(cleaned)) conclusions.push(cleaned);
    } else if (/^(Uptime (anterior|atual):|Ethernet |Amostra de ping UISP:|Estado de alimentação UISP:|Em bateria:|Tensão de entrada:|Tempo de bateria informado:|Possível falha a montante:|Caminho estimado UISP:)/.test(token)) {
      const uptime = token.match(/^Uptime (anterior|atual): (\d+)h (\d+)min (\d+)s$/);
      const seconds = token.match(/^Uptime (anterior|atual): (\d+) s$/);
      if (uptime) token = 'Uptime ' + uptime[1] + ': ' + uptimeText(+uptime[2] * 3600 + +uptime[3] * 60 + +uptime[4]);
      else if (seconds) token = 'Uptime ' + seconds[1] + ': ' + uptimeText(+seconds[2]);
      if (token.startsWith('Uptime anterior:')) phase = 'before';
      if (token.startsWith('Uptime atual:')) phase = 'after';
      const list = phase === 'before' ? before : after;
      if (!list.includes(token)) list.push(token);
    } else break;
    end = from + (next < 0 ? rest.length : next);
  }
  if (!sawNormal && replacementText == null) return null;
  if (replacementText != null) {
    const body = replacementText.startsWith(incident.device_name + '\n')
      ? replacementText.slice(incident.device_name.length + 1) : replacementText;
    return message.slice(0, start) + body + (sawNote ? '\n' + openNote : '') + message.slice(end);
  }
  const reading = [before.length ? 'Antes: ' + before.join(' · ') : '',
    after.length ? 'Após: ' + after.join(' · ') : ''].filter(Boolean).join(' | ');
  const conclusion = conclusions.length ? conclusions : ['Oscilação de comunicação observada.'];
  const count = completed ?? priorCount;
  if (count != null && count > 0)
    conclusion.push('Este incidente já aconteceu ' + count + (count === 1 ? ' vez.' : ' vezes.'));
  const replacement = [[down, normal, duration].join(' | '), reading, conclusion.join(' | '),
    sawNote ? openNote : ''].filter(Boolean).join('\n');
  return message.slice(0, start) + replacement + message.slice(end);
}

function deviceBlock(message: string, incident: RadioEvent) {
  const name = radioName(incident);
  const start = message === name || message.startsWith(name + '\n') ? 0 : message.indexOf('\n' + name + '\n') + 1;
  if (start === 0 && !message.startsWith(name + '\n')) return null;
  const separator = message.indexOf('\n\n', start);
  const end = separator < 0 ? message.length : separator;
  return { start, end, text: message.slice(start, end) };
}

export function appendRadioDown(message: string, incident: RadioEvent, previous: Date | null) {
  if (message.includes(eventMarker(incident.id, 'DOWN')) ||
      downTextCandidates(incident, previous).some((text) => message.includes(text))) return message;
  const block = deviceBlock(message, incident);
  if (block) {
    if (block.text.split('\n').includes(downLine(incident))) return message;
    const note = block.text.indexOf('\n' + openNote);
    const pos = note < 0 ? block.end : block.start + note;
    return message.slice(0, pos) + '\n' + [downLine(incident), details(incident, 'DOWN')].filter(Boolean).join('\n') + message.slice(pos);
  }
  return [message, radioEventText(incident, 'DOWN', previous)].filter(Boolean).join('\n\n');
}

// Insere a normalização logo após a queda correspondente no bloco do equipamento.
export function appendRadioOnline(message: string, incident: RadioEvent, previous: Date | null) {
  const online = radioEventText(incident, 'UP', previous).split('\n');
  const onlineBody = online.filter((line) => line !== openNote).join('\n');
  if (message.includes(eventMarker(incident.id, 'UP')) ||
      message.includes(legacyRadioEventText(incident, 'UP', previous))) return message;
  const block = deviceBlock(message, incident);
  const line = downLine(incident);
  if (block && block.text.split('\n').includes(line)) {
    let pos = block.start + block.text.indexOf(line) + line.length;
    const downDetails = details(incident, 'DOWN');
    if (downDetails && message.slice(pos).startsWith('\n' + downDetails)) pos += downDetails.length + 1;
    if (message.slice(pos).startsWith('\n' + online[0])) return message;
    const hasNote = block.text.includes(openNote);
    const addition = '\n' + onlineBody + (hasNote ? '' : '\n' + openNote);
    // A nota fica ao final do bloco quando há reincidências.
    if (hasNote) return message.slice(0, pos) + addition + message.slice(pos);
    if (pos !== block.end) return message.slice(0, pos) + '\n' + onlineBody + message.slice(pos, block.end) + '\n' + openNote + message.slice(block.end);
    return message.slice(0, pos) + addition + message.slice(pos);
  }
  for (const down of downTextCandidates(incident, previous)) {
    const start = message.indexOf(down);
    if (start < 0) continue;
    const end = start + down.length;
    if (message.slice(end).startsWith('\n' + online[0])) return message;
    return message.slice(0, end) + '\n' + online.join('\n') + message.slice(end);
  }
  const withDown = appendRadioDown(message, incident, previous);
  if (withDown !== message) return appendRadioOnline(withDown, incident, previous);
  return message;
}

// Atualiza apenas trechos gerados anteriormente cujo conteúdo corresponde integralmente ao evento.
export function normalizeRadioEvent(message: string, incident: RadioEvent, previous: Date | null) {
  let result = message;
  const oldDown = legacyRadioEventText(incident, 'DOWN', previous);
  const oldOnline = incident.resolved_at ? legacyRadioEventText(incident, 'UP', previous) : null;
  const hadOnline = !!oldOnline && result.includes(oldOnline);
  if (hadOnline) result = result.replace(oldOnline!, '').replace(/\n{3,}/g, '\n\n').trim();
  const newDown = radioEventText(incident, 'DOWN', previous);
  for (const old of [oldDown, legacyRadioEventText(incident, 'DOWN', null),
    radioName(incident) + ' offline detectado em ' + stamp(incident.opened_at)]) {
    if (result.includes(old)) result = result.replace(old, newDown);
  }
  return hadOnline ? appendRadioOnline(result, incident, previous) : result;
}

// Retira apenas blocos sintéticos de POP gerados por versões anteriores.
export function removePopAnnotations(message: string, incident: RadioEvent, previous: Date | null) {
  if (incident.kind !== 'POP') return message;
  const oldDown = legacyRadioEventText(incident, 'DOWN', previous);
  const newDown = radioEventText(incident, 'DOWN', previous);
  const oldUp = incident.resolved_at ? legacyRadioEventText(incident, 'UP', previous) : null;
  const newUp = incident.resolved_at ? radioEventText(incident, 'UP', previous) : null;
  const interimUp = incident.resolved_at ? 'Online detectado em ' + stamp(incident.resolved_at) : null;
  let result = message;
  for (const down of [oldDown, newDown]) {
    for (const up of [oldUp, newUp, interimUp]) {
      if (up) for (const sep of ['\n\n', '\n']) result = result.replace(down + sep + up, '');
    }
  }
  for (const part of [oldDown, newDown, oldUp]) if (part) result = result.replace(part, '');
  return result === message ? message : result.replace(/\n{3,}/g, '\n\n').trim();
}
