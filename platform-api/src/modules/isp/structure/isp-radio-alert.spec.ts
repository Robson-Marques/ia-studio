import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { advanceAlertWatch, alertEpisodeMessage, alertEvidence, latencyEvidence, repairLegacyEvidence, stripUnavailableLatency } from './isp-radio-alert.logic';
import { reconcileRadioAlerts } from './isp-radio-alert.repository';
import type { RadioObservation } from './isp-radio-monitor.repository';

const base = Date.parse('2026-12-31T12:00:00Z');
const date = (minutes: number) => new Date(base + minutes * 60000);
const sample = (minute: number, ms: number) => ({ at: date(minute).toISOString(), ms });

test('latência sustentada e evidência ausente ou isolada', () => {
  const high = [sample(0, 120), sample(1, 130), sample(2, 140)];
  const w = advanceAlertWatch(undefined, 'online', high, date(2));
  assert.equal(w.current_kind, 'LATENCY');
  assert.match(latencyEvidence(w, date(2))!, /140 ms.*latência elevada sustentada/);
  const repeated = advanceAlertWatch(w, 'offline', high, date(3));
  assert.equal(repeated.high_count, 3);
  const low = advanceAlertWatch(repeated, 'online', [sample(4, 60), sample(5, 65)], date(5));
  assert.equal(low.current_kind, null);
  assert.equal(advanceAlertWatch(undefined, 'offline', high, date(20)).current_kind, 'COMMUNICATION');
  const isolated = advanceAlertWatch(undefined, 'offline', [sample(0, 150)], date(0));
  assert.match(latencyEvidence(isolated, date(0))!, /150 ms.*amostra elevada isolada/);
  assert.equal(latencyEvidence(advanceAlertWatch(undefined, 'offline', [], date(0)), date(0)), null);
  assert.match(alertEpisodeMessage('AP A', 'LATENCY', date(0), 3, false), /3 vezes.*|Estado: normalizado/);
  const blocked = advanceAlertWatch({ ...repeated, blocked_until_clear: true }, 'offline', [], date(4));
  assert.equal(blocked.current_kind, null);
  assert.equal(blocked.blocked_until_clear, true);
});

test('remove somente o aviso de latência indisponível', () => {
  const prefix = 'AP A\nPerda de comunicação | Estado: ativo';
  assert.equal(stripUnavailableLatency(prefix + ' | Latência UISP indisponível no momento do registro.'), prefix);
  assert.equal(stripUnavailableLatency(prefix + ' | Último ping UISP: 20 ms.'), prefix + ' | Último ping UISP: 20 ms.');
});

test('descreve a medição que sustentou a classificação de latência', () => {
  const w = advanceAlertWatch(undefined, 'online', [sample(0, 120), sample(1, 130), sample(2, 140)], date(2));
  assert.match(alertEvidence('LATENCY', 'DOWN', w, undefined, date(2)), /ping 140 ms, 3 amostras elevadas desde/);
  const low = advanceAlertWatch(w, 'online', [sample(3, 60), sample(4, 65)], date(4));
  assert.match(alertEvidence('LATENCY', 'UP', low, undefined, date(4)), /ping normalizado em 65 ms/);
  assert.equal(alertEvidence('LATENCY', 'DOWN', w, undefined, date(20)), '');
  assert.equal(alertEvidence('COMMUNICATION', 'UP', low, undefined, date(4)), 'Evidência: UISP offline → online');
});

test('corrige frases legadas sem inventar leituras históricas', () => {
  assert.equal(repairLegacyEvidence('Oscilação de comunicação observada.'), 'Evidência: UISP offline → online.');
  const old = repairLegacyEvidence('Reinicialização provável | Estado: registrado\nReinicialização provável pelo uptime.');
  assert.match(old, /Reinício indicado pelo uptime/);
  assert.match(old, /leituras históricas não registradas/);
  assert.doesNotMatch(old, /provável/);
});

test('conta apenas retornos e mantém o episódio durante a OS aberta', async () => {
  const watches: any[] = [], episodes: any[] = [], events: any[] = [];
  const tx: any = {
    ispRadioAlertWatch: { findMany: async () => watches },
    ispRadioTicket: { findMany: async () => [{ id: 'ticket' }] },
    ispRadioAlertEpisode: {
      findMany: async () => episodes.filter(e => !e.closed_at || e.ticket_id === 'ticket'),
      create: async ({ data }: any) => {
        const e = { ...data, id: String(episodes.length + 1), revision: 1, accounted_cycles: 0,
          summary_pending: false, closed_at: null, ticket_id: 'ticket' };
        episodes.push(e); return e;
      },
      update: async ({ where, data }: any) => {
        const e = episodes.find(x => x.id === where.id);
        for (const [key, value] of Object.entries(data)) {
          if (value && typeof value === 'object' && 'increment' in value) e[key] += (value as any).increment;
          else e[key] = value;
        }
        return e;
      },
    },
    ispRadioHealthEvent: { createMany: async ({ data }: any) => events.push(...data) },
    $executeRaw: async (_sql: TemplateStringsArray, json: string) => {
      for (const w of JSON.parse(json)) {
        for (const field of ['high_started_at', 'last_sample_at']) if (w[field]) w[field] = new Date(w[field]);
        const i = watches.findIndex(x => x.device_id === w.device_id);
        if (i < 0) watches.push(w); else watches[i] = w;
      }
    },
  };
  const d: RadioObservation = { id: 'd', name: 'AP A', site_id: 's', site_name: 'POP A',
    state: 'offline', model: '', type: '', tags: [], last_seen: null, is_radio: true, is_ap: true };
  const run = (minute: number, state: RadioObservation['state']) =>
    reconcileRadioAlerts(tx, 'u', date(minute), [{ ...d, state }], [], []);
  await run(0, 'offline'); await run(1, 'offline');
  assert.equal(episodes[0].occurrence_count, 0);
  assert.equal(events.length, 1);
  await run(2, 'online');
  assert.equal(episodes[0].occurrence_count, 1);
  assert.equal(events.length, 2);
  await run(120, 'online'); await run(121, 'offline');
  assert.equal(episodes.length, 1);
  assert.equal(episodes[0].occurrence_count, 1);
  assert.equal(events.length, 3);
  assert.match(events[2].message, /Evidência: UISP offline/);
  await run(122, 'unknown');
  assert.equal(episodes[0].occurrence_count, 1);
  await run(123, 'online');
  assert.equal(episodes[0].occurrence_count, 2);
  assert.equal(events.length, 4);
  assert.match(events[3].message, /UISP offline → online.*2 vezes/);
  const oldMessage = episodes[0].message + ' | Latência UISP indisponível no momento do registro.';
  episodes[0].message = oldMessage;
  await run(124, 'online');
  assert.equal(events.length, 5);
  assert.equal(events[4].format_only, true);
  assert.equal(events[4].previous_message, oldMessage);
  assert.equal(events[4].cycle_count, null);
  assert.doesNotMatch(episodes[0].message, /Latência UISP indisponível/);
});

test('incorpora incidente legado com OS aberta sem criar outro aviso inicial', async () => {
  const events: any[] = [], episodes: any[] = [], adopted: any[] = [];
  const tx: any = {
    ispRadioAlertWatch: { findMany: async () => [] },
    ispRadioTicket: { findMany: async () => [{ id: 't' }] },
    ispRadioAlertEpisode: {
      findMany: async () => episodes,
      create: async ({ data }: any) => { const e = { ...data, id: 'ep', revision: 1 }; episodes.push(e); return e; },
      update: async ({ data }: any) => { const e = episodes[0]; Object.assign(e, data);
        if (data.revision?.increment) e.revision += data.revision.increment;
        return e; },
    },
    ispRadioIncident: { updateMany: async (args: any) => adopted.push(args) },
    ispRadioHealthEvent: { createMany: async ({ data }: any) => events.push(...data) },
    $executeRaw: async () => 0,
  };
  const device: RadioObservation = { id: 'd', name: 'AP A', site_id: 's', site_name: 'POP A',
    state: 'online', model: '', type: '', tags: [], last_seen: null, is_radio: true, is_ap: true };
  const legacy: any = { id: 'i', device_id: 'd', opened_at: date(0),
    ticket_occurrence: { ticket_id: 't', ticket: { id: 't', ixc_os_id: '42', closed_at: null } } };
  await reconcileRadioAlerts(tx, 'u', date(2), [device], [], [legacy]);
  assert.equal(adopted.length, 1);
  assert.equal(episodes[0].legacy_incident_id, 'i');
  assert.equal(events.length, 1);
  assert.equal(events[0].ticket_id, 't');
  assert.equal(events[0].cycle_count, 1);
});
