import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { buildTopology, connectedStations, diagnosticText, healthChanges, latestLatency, radioDiagnostic, readRadioMetrics, uptimeText } from './uisp-telemetry';
import { radioEventText, appendRadioOnline, compactRadioLines, expandRadioLines } from './isp-radio-ticket.logic';

const t0 = new Date('2026-12-30T19:00:00Z');
const t1 = new Date('2026-12-30T19:05:00Z');
const metric = (uptime: number, speed: string, lastSeen: Date, battery = false) => readRadioMetrics({
  overview: { uptime, lastSeen: lastSeen.toISOString(), runningOnBattery: battery, voltage: 24 },
  interfaces: [{ identification: { name: 'eth0', type: 'eth' }, status: { currentSpeed: speed, plugged: true } }],
})!;

test('lê velocidade negociada, duplex e alimentação sem usar a velocidade configurada', () => {
  const m = readRadioMetrics({ overview: { uptime: 0, runningOnBattery: false, voltage: 24 }, interfaces: [
    { identification: { name: 'eth0', type: 'eth' }, status: { speed: '1000-full', currentSpeed: '10-half', plugged: true } },
    { identification: { name: 'eth1', type: 'eth' }, status: { currentSpeed: '100-full', plugged: false } },
    { identification: { name: 'wlan0', type: 'wlan' }, status: { currentSpeed: '1000-full' } },
  ] })!;
  assert.deepEqual(m.ports, [{ name: 'eth0', mbps: 10, duplex: 'half' }]);
  assert.equal(m.runningOnBattery, false);
  assert.equal(m.uptime, 0);
  assert.equal(readRadioMetrics({}), null);
});

test('distingue continuidade, reinício provável e leitura em cache', () => {
  const before = metric(1000, '1000-full', t0);
  const sample = { last_state: 'offline', last_online_at: t0, metrics: before };
  const continuous = radioDiagnostic(sample, metric(1300, '100-full', t1, true), t1);
  assert.equal(continuous.restart, false);
  assert.deepEqual(healthChanges(continuous).map((x) => x.kind), ['POWER_CHANGED', 'ETHERNET_DEGRADED']);
  assert.match(diagnosticText(continuous, 'UP'), /1000 Mbps FULL → 100 Mbps FULL/);
  const reboot = radioDiagnostic(sample, metric(30, '10-half', t1), t1);
  assert.equal(reboot.restart, true);
  assert.match(diagnosticText(reboot, 'UP'), /uptime 0h 16min 40s → 0h 0min 30s; reinício identificado/);
  assert.equal(radioDiagnostic(sample, before, t1).restart, false);
  assert.equal(radioDiagnostic({ ...sample, metrics: { uptime: 1000, ports: [] } },
    { uptime: 1000, power: null, batteryTime: null, ports: [] }, t1).restart, null);
  // A mudança de relógio não pode situar o suposto boot antes da leitura anterior.
  assert.notEqual(radioDiagnostic(sample, metric(900, '1000-full', t1), t1).restart, true);
});

test('orienta enlaces por gateway e não atribui falha a pai com rota alternativa', () => {
  const devices = [
    { id: 'g', name: 'Gateway', site_id: 's', state: 'online' as const, role: 'gateway' },
    { id: 'p', name: 'AP pai', site_id: 's', state: 'offline' as const },
    { id: 'c', name: 'CLI', site_id: 's', state: 'offline' as const },
    { id: 'a', name: 'Alternativo', site_id: 's', state: 'online' as const },
    { id: 'b', name: 'Rota', site_id: 's', state: 'online' as const },
  ];
  const link = (a: string, b: string) => ({ id: a + b, from: { device: { identification: { id: a } } },
    to: { device: { identification: { id: b } } }, type: 'wireless', state: 'active' });
  const links = [link('g', 'p'), link('p', 'c')];
  const sites = [{ id: 's', name: 'POP' }];
  const topology = buildTopology(links, devices, sites);
  assert.deepEqual(topology.devices.c.path, ['Gateway', 'AP pai', 'CLI']);
  assert.equal(topology.devices.c.upstream, 'AP pai');
  const redundant = buildTopology([...links, link('g', 'a'), link('a', 'b'), link('b', 'c')], devices, sites);
  assert.equal(redundant.devices.c.upstream, null);
  assert.equal(buildTopology(null, devices, sites).available, false);
});

test('mantém queda e normalização em ordem no bloco do dispositivo', () => {
  const d = radioDiagnostic({ last_state: 'offline', last_online_at: t0, metrics: metric(1000, '1000-full', t0) },
    metric(30, '100-full', t1), t1);
  const incident = { id: 'i', device_name: 'AP GALDINO', site_name: 'POP GALDINO', opened_at: t0,
    resolved_at: t1, kind: 'DEVICE', diagnostics: d };
  const down = radioEventText(incident, 'DOWN', null);
  const message = appendRadioOnline(down, incident, null);
  assert.doesNotMatch(message, /Site:|POP GALDINO/);
  assert.ok(message.indexOf('Queda detectada') < message.indexOf('Normalização detectada'));
  assert.match(message, /1000 Mbps FULL → 100 Mbps FULL/);
  assert.equal(appendRadioOnline(message, incident, null), message);
  const compact = compactRadioLines(message, incident);
  assert.match(compact, /Queda detectada em [^\n]+ \| Normalização detectada em [^\n]+ \| Duração observada:/);
  assert.match(compact, /1000 Mbps FULL → 100 Mbps FULL/);
  assert.equal(expandRadioLines(compact, incident), message);
});

test('formata uptime e deixa leituras incompatíveis inconclusivas', () => {
  assert.equal(uptimeText(114596), '1d 7h 49min 56s');
  assert.equal(uptimeText(238 * 3600 + 59 * 60 + 10), '9d 22h 59min 10s');
  const before = metric(114596, '100-full', t0);
  const after = metric(151192, '100-full', new Date(t0.getTime() + 59000));
  const d = radioDiagnostic({ last_state: 'offline', last_online_at: t0, metrics: before }, after, t1);
  assert.equal(d.restart, null);
  assert.doesNotMatch(diagnosticText(d, 'UP'), /Uptime compatível com continuidade/);
});

test('seleciona ping recente e nomes de estações conectadas sem expor IP', () => {
  assert.deepEqual(latestLatency({ ping: [
    { x: t0.getTime(), y: 20 }, { x: t1.getTime() / 1000, y: 45 }, { x: t1.getTime(), y: null },
  ] }, t1), { ms: 45, at: t1.toISOString() });
  assert.equal(latestLatency({ ping: [{ x: t0.getTime(), y: 1 }] }, new Date(t0.getTime() + 3600001)), null);
  const station = { connected: true, name: 'CLI A', ipAddress: '192.168.1.2', mac: 'abc', latency: 12 };
  assert.deepEqual(connectedStations({ interfaces: [{ stations: [station, station,
    { connected: false, name: 'CLI B' }, { connected: true, name: '192.168.1.3' }] }] }), [{ name: 'CLI A', latencyMs: 12 }]);
});

test('converte diagnóstico v94 com segundos para o histórico compacto', () => {
  const d = radioDiagnostic({ last_state: 'offline', last_online_at: t0, metrics: metric(1000, '1000-full', t0) },
    metric(1300, '100-full', t1), t1);
  const incident = { id: 'old', device_name: 'AP', site_name: 'POP', opened_at: t0, resolved_at: t1,
    kind: 'DEVICE', diagnostics: d };
  const down = radioEventText(incident, 'DOWN', null).replace('0h 16min 40s', '1000 s');
  const up = radioEventText(incident, 'UP', null).replace('0h 21min 40s', '1300 s');
  const old = down + '\n' + up.replace('Sem reinicialização detectada pelo uptime.', 'Uptime compatível com continuidade.');
  const compact = compactRadioLines(expandRadioLines(old + '\nNota da equipe', incident), incident);
  assert.match(compact, /Queda detectada em [^\n]+ \| Normalização detectada em [^\n]+ \| Duração observada:/);
  assert.match(compact, /Nota da equipe/);
});

test('explica perda sem reinício e informa o ping observado com evidência temporal', () => {
  const before = { ...metric(1000, '1000-full', t0), latency: { ms: 145, at: t0.toISOString() } };
  const after = { ...metric(1300, '1000-full', t1), latency: { ms: 42, at: t1.toISOString() } };
  const d = { ...radioDiagnostic({ last_state: 'offline', last_online_at: t0, metrics: before }, after, t1),
    communication_interrupted: true };
  const text = diagnosticText(d, 'UP');
  assert.match(text, /UISP: offline → online/);
  assert.match(text, /Amostra de ping UISP: 42 ms/);
  assert.match(text, /Latência elevada antes da perda: 145 ms/);
  assert.doesNotMatch(text, /Causa não confirmada/);
  assert.doesNotMatch(text, /Uptime compatível com continuidade/);
});
