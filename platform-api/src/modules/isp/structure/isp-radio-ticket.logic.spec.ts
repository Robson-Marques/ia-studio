import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { appendRadioDown, appendRadioOnline, compactRadioLines, elapsed, eventMarker, expandRadioLines, legacyRadioEventText, normalizeRadioEvent, radioEventText, removePopAnnotations, repairRadioLayout, ticketState } from './isp-radio-ticket.logic';

const incident = { id: 'i1', device_name: 'AP', site_name: 'POP',
  opened_at: new Date('2026-01-01T12:00:00Z'), resolved_at: new Date('2026-01-01T12:02:00Z') };

test('normalização registra horário, duração e mantém a OS aberta', () => {
  const text = radioEventText(incident, 'UP', null);
  assert.match(text, /^Normalização detectada em /);
  assert.match(text, /Duração observada: 0h 2min 0s/);
  assert.match(text, /permanece aberto/);
  assert.ok(!text.includes(eventMarker('i1', 'UP')));
  assert.doesNotMatch(text, /IASTUDIO-RADIO/);
  assert.throws(() => radioEventText({ ...incident, resolved_at: null }, 'UP', null));
});

test('insere o online abaixo da queda correta e preserva os demais equipamentos', () => {
  const other = { ...incident, id: 'i2', device_name: 'CLI IGREJA ROQUE' };
  const down = radioEventText(incident, 'DOWN', null);
  const otherDown = radioEventText(other, 'DOWN', null);
  const message = down + '\n\n' + otherDown + '\n\nNota da equipe';
  const updated = appendRadioOnline(message, other, null);
  assert.equal(updated, down + '\n\n' + otherDown + '\n' + radioEventText(other, 'UP', null) + '\n\nNota da equipe');
  assert.equal(appendRadioOnline(updated, other, null), updated);
  const old = legacyRadioEventText(other, 'DOWN', null);
  assert.equal(appendRadioOnline(old + '\n\nNota', other, null), old + '\n' + radioEventText(other, 'UP', null) + '\n\nNota');
});

test('reincidência reutiliza o nome e a nota, registrando só o novo ciclo', () => {
  const text = radioEventText(incident, 'DOWN', new Date('2026-01-01T11:59:00Z'));
  assert.match(text, /Queda detectada/);
  const first = appendRadioOnline(text, incident, null);
  const next = { ...incident, id: 'i2', opened_at: new Date('2026-01-01T13:00:00Z'),
    resolved_at: new Date('2026-01-01T13:01:00Z') };
  const result = appendRadioOnline(appendRadioDown(first, next, incident.resolved_at), next, incident.resolved_at);
  assert.equal(result.split('AP').length - 1, 1);
  assert.equal(result.split('Queda detectada').length - 1, 2);
  assert.equal(result.split('Normalização detectada').length - 1, 2);
  assert.equal(result.split('permanece aberto').length - 1, 1);
  assert.equal(appendRadioOnline(result, next, incident.resolved_at), result);
  assert.equal(elapsed(-5), '0h 0min 0s');
});

test('compacta a mensagem antiga reconhecida e preserva notas da equipe', () => {
  const old = legacyRadioEventText(incident, 'DOWN', null) + '\n\n' +
    legacyRadioEventText(incident, 'UP', null) + '\n\nNota da equipe';
  const expected = radioEventText(incident, 'DOWN', null) + '\n' +
    radioEventText(incident, 'UP', null) + '\n\nNota da equipe';
  assert.equal(normalizeRadioEvent(old, incident, null), expected);
  assert.equal(normalizeRadioEvent(expected, incident, null), expected);
});

test('remove texto sintético do POP e mantém nomes reais e notas', () => {
  const pop = { ...incident, kind: 'POP', device_name: 'POP GALDINO I', site_name: 'POP GALDINO I' };
  const ap = { ...incident, device_name: 'AP GALDINO', site_name: pop.site_name };
  const cli = { ...incident, id: 'i2', device_name: 'CLI GALDINO', site_name: pop.site_name };
  const devices = appendRadioOnline(appendRadioDown(radioEventText(ap, 'DOWN', null), cli, null), cli, null);
  const old = legacyRadioEventText(pop, 'DOWN', null) + '\n\n' + legacyRadioEventText(pop, 'UP', null);
  const cleaned = removePopAnnotations(old + '\n\n' + devices + '\n\nNota da equipe', pop, null);
  assert.doesNotMatch(cleaned, /POP GALDINO|Site:/);
  assert.match(cleaned, /AP GALDINO\nQueda detectada/);
  assert.match(cleaned, /CLI GALDINO\nQueda detectada[^\n]+\nNormalização detectada/);
  assert.match(cleaned, /Nota da equipe/);
});

test('status desconhecido nunca autoriza criar outro atendimento', () => {
  assert.equal(ticketState({ status: 'T', su_status: 'EP', finalizar_atendimento: 'N' }), 'open');
  assert.equal(ticketState({ status: 'T', su_status: 'S' }), 'closed');
  assert.equal(ticketState({ status: 'F' }), 'closed');
  assert.equal(ticketState({ status: 'T', su_status: 'NOVO' }), 'unknown');
});

test('cada ciclo ocupa uma linha e pode ser reaberto para edição sem perder notas', () => {
  const expanded = appendRadioOnline(radioEventText(incident, 'DOWN', null), incident, null) + '\n\nNota da equipe';
  const compact = compactRadioLines(expanded, incident);
  assert.match(compact, /AP\nQueda detectada em [^\n]+ \| Normalização detectada em [^\n]+ \| Duração observada: 0h 2min 0s/);
  assert.equal(expandRadioLines(compact, incident), expanded);
  assert.equal(compactRadioLines(compact, incident), compact);
  const next = { ...incident, id: 'i2', opened_at: new Date('2026-01-01T13:00:00Z'),
    resolved_at: new Date('2026-01-01T13:01:00Z') };
  const down = compactRadioLines(appendRadioDown(compact, next, incident.resolved_at), next);
  const both = compactRadioLines(appendRadioOnline(expandRadioLines(down, next), next, incident.resolved_at), next);
  assert.equal(both.split('Queda detectada').length - 1, 2);
  assert.equal(both.split('Normalização detectada').length - 1, 2);
  assert.match(both, /Nota da equipe/);
  assert.equal(compactRadioLines(appendRadioOnline(expandRadioLines(both, next), next, incident.resolved_at), next), both);
});

test('reformata ciclo antigo em horas sem perder a conclusão ou notas', () => {
  const opened = new Date('2026-12-31T14:32:00Z'), resolved = new Date('2026-12-31T14:33:00Z');
  const metrics = (uptime: number) => ({ uptime, power: null, batteryTime: null,
    ports: [{ name: 'eth0', mbps: 100, duplex: 'full' as const }] });
  const incident = { id: 'layout', device_name: 'CLI VILA 2', site_name: 'POP',
    opened_at: opened, resolved_at: resolved, diagnostics: {
      before: metrics(238 * 3600 + 59 * 60 + 10), after: metrics(239 * 3600 + 2 * 60 + 25),
      before_at: opened.toISOString(), restart: false, communication_interrupted: true, upstream: null, path: [] } };
  const old = 'CLI VILA 2\nQueda detectada em 31/12/2026, 11:32:00 | Normalização detectada em 31/12/2026, 11:33:00 | Duração observada: 0h 1min 0s | Antes: Uptime anterior: 238h 59min 10s · Ethernet eth0: 100 Mbps FULL | Após: Uptime atual: 239h 2min 25s · Ethernet eth0: 100 Mbps FULL · Oscilação de comunicação observada, sem reinício detectado. Causa não confirmada.\nAtendimento permanece aberto para encerramento pela equipe.\nNota da equipe';
  const result = repairRadioLayout(old, incident, 3)!;
  assert.match(result, /Queda detectada em [^\n]+ \| Normalização detectada em [^\n]+ \| Duração observada: 0h 1min 0s\nAntes: Uptime anterior: 9d 22h 59min 10s/);
  assert.match(result, /Após: Uptime atual: 9d 23h 2min 25s · Ethernet eth0: 100 Mbps FULL\nOscilação de comunicação observada. \| Este incidente já aconteceu 3 vezes/);
  assert.match(result, /Nota da equipe/);
  assert.equal(repairRadioLayout(result, incident, 3), result);
  const mixed = old.replace(' | Normalização', '\nNormalização').replace(' | Duração', '\nDuração')
    .replace(' | Antes:', '\nUptime atual: 239h 2min 25s\nEthernet eth0: 100 Mbps FULL\nSem reinicialização detectada; perda de comunicação observada. Causa não confirmada.\nAtendimento permanece aberto para encerramento pela equipe. | Normalização detectada em 31/12/2026, 11:33:00 | Duração observada: 0h 1min 0s | Antes:');
  const fixed = repairRadioLayout(mixed, incident, 3)!;
  assert.equal(fixed.split('Normalização detectada').length - 1, 1);
  assert.equal(fixed.split('Atendimento permanece').length - 1, 1);
  assert.doesNotMatch(fixed, /Causa não confirmada|238h/);
  const generatedOnly = mixed.replace('\nNota da equipe', '');
  const repairedOnly = repairRadioLayout(generatedOnly, incident, 3)!;
  assert.equal(repairedOnly.split('Oscilação de comunicação observada.').length - 1, 1);
  assert.equal(repairedOnly.split('Este incidente já aconteceu').length - 1, 1);
  assert.equal(repairedOnly.split('Atendimento permanece').length - 1, 1);
  assert.doesNotMatch(repairedOnly, /Nota da equipe/);
});
