import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { advanceAlertWatch, alertEpisodeMessage, latencyEvidence, SUMMARY_MS } from './isp-radio-alert.logic';
import { reconcileRadioAlerts } from './isp-radio-alert.repository';
import type { RadioObservation } from './isp-radio-monitor.repository';

const base = Date.parse('2026-12-31T12:00:00Z');
const date = (minutes: number) => new Date(base + minutes * 60000);
const sample = (minute: number, ms: number) => ({ at: date(minute).toISOString(), ms });

test('exige latência sustentada e amostras novas para normalizar', () => {
  const high = [sample(0, 120), sample(1, 130), sample(2, 140)];
  const w = advanceAlertWatch(undefined, 'online', high, date(2));
  assert.equal(w.current_kind, 'LATENCY');
  assert.match(latencyEvidence(w, date(2)), /140 ms.*latência elevada sustentada/);
  const repeated = advanceAlertWatch(w, 'offline', high, date(3));
  assert.equal(repeated.high_count, 3);
  assert.equal(repeated.current_kind, 'LATENCY');
  const unknown = advanceAlertWatch(repeated, 'unknown', [], date(4));
  assert.equal(unknown.communication_active, true);
  const low = advanceAlertWatch(unknown, 'online', [sample(4, 60), sample(5, 65)], date(5));
  assert.equal(low.current_kind, null);
  assert.equal(advanceAlertWatch(undefined, 'offline', high, date(20)).current_kind, 'COMMUNICATION');
  const isolated = advanceAlertWatch(undefined, 'offline', [sample(0, 150)], date(0));
  assert.equal(isolated.current_kind, 'COMMUNICATION');
  assert.match(latencyEvidence(isolated, date(0)), /150 ms.*amostra elevada isolada/);
  assert.match(latencyEvidence(advanceAlertWatch(undefined, 'offline', [], date(0)), date(0)), /indisponível/);
  assert.match(alertEpisodeMessage('AP A', 'LATENCY', date(0), 3, false), /Ocorrências: 3.*normalizado/);
});

test('persiste primeiro evento, agrega oscilações e só publica resumo na janela', async () => {
  const watches: any[] = [], episodes: any[] = [], events: any[] = [], messages: any[] = [];
  const tx: any = {
    ispRadioAlertWatch: { findMany: async () => watches },
    ispRadioAlertEpisode: {
      findMany: async () => episodes.filter(e => !e.closed_at),
      create: async ({ data }: any) => {
        const e = { ...data, id: String(episodes.length + 1), revision: 1, occurrence_count: 1,
          reported_count: 1, summary_pending: false, closed_at: null };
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
    ispWhatsappGroupRoute: { findMany: async () => [{ id: 'group' }] },
    ispRadioHealthEvent: { createMany: async ({ data }: any) => events.push(...data) },
    ispWhatsappGroupEvent: { createMany: async ({ data }: any) => messages.push(...data) },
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
  await run(0, 'offline');
  await run(1, 'offline');
  await run(2, 'online');
  await run(3, 'offline');
  await run(4, 'online');
  assert.equal(episodes.length, 1);
  assert.equal(episodes[0].occurrence_count, 2);
  assert.equal(events.length, 1);
  assert.equal(messages.length, 1);
  await run(60, 'online');
  assert.equal(events.length, 2);
  assert.equal(messages.length, 2);
  assert.match(events[1].message, /Ocorrências: 2/);
  assert.equal(events[1].previous_message, events[0].message);
  assert.equal(episodes[0].next_summary_at.getTime(), date(120).getTime());
  assert.equal(SUMMARY_MS, 3600000);
  await run(64, 'online');
  assert.ok(episodes[0].closed_at);
  await run(65, 'offline');
  assert.equal(episodes.length, 2);
  assert.equal(events.length, 3);
});
