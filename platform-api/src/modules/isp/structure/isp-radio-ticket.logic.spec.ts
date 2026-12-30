import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { elapsed, eventMarker, radioEventText, ticketState } from './isp-radio-ticket.logic';

const incident = { id: 'i1', device_name: 'AP', site_name: 'POP',
  opened_at: new Date('2026-01-01T12:00:00Z'), resolved_at: new Date('2026-01-01T12:02:00Z') };

test('normalização registra duração e mantém o atendimento aberto', () => {
  const text = radioEventText(incident, 'UP', null);
  assert.match(text, /Duração observada: 0h 2min 0s/);
  assert.match(text, /permanece aberto/);
  assert.ok(!text.includes(eventMarker('i1', 'UP')));
  assert.doesNotMatch(text, /IASTUDIO-RADIO/);
  assert.throws(() => radioEventText({ ...incident, resolved_at: null }, 'UP', null));
});

test('reincidência registra intervalo desde a normalização anterior', () => {
  const text = radioEventText(incident, 'DOWN', new Date('2026-01-01T11:59:00Z'));
  assert.match(text, /Reincidência/);
  assert.match(text, /0h 1min 0s/);
  assert.equal(elapsed(-5), '0h 0min 0s');
});

test('status desconhecido nunca autoriza criar outro atendimento', () => {
  assert.equal(ticketState({ status: 'T', su_status: 'EP', finalizar_atendimento: 'N' }), 'open');
  assert.equal(ticketState({ status: 'T', su_status: 'S' }), 'closed');
  assert.equal(ticketState({ status: 'F' }), 'closed');
  assert.equal(ticketState({ status: 'T', su_status: 'NOVO' }), 'unknown');
});
