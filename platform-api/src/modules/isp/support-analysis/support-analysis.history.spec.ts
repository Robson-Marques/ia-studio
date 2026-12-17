import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { Connection } from '@prisma/client';
import { SupportAnalysisReader } from './support-analysis.reader';
import { buildCustomerHistory } from './support-analysis.history';
import { buildOrderBatchPrompt } from './support-analysis.prompts';
import { AnalysisWorkOrder } from './support-analysis.helpers';
import { SafeIxcOrder } from './support-analysis.types';

function connection() {
  return { id: 'ixc-connection', name: 'IXC', provider_key: 'ixc' } as unknown as Connection;
}

function historyOrder(id: string, subjectId: string, opened: string, overrides: Partial<SafeIxcOrder> = {}): SafeIxcOrder {
  return {
    id, id_cliente: '2070', id_assunto: subjectId, status: 'F',
    status_conexao: null, status_assinatura: null, status_sla: null, status_pesquisa_satisfacao: null,
    tipo: 'C', subject_type: null, origem_os_aberta: null,
    id_contrato_kit: '71', id_login: '82', id_estrutura: null,
    id_su_diagnostico: null, id_diagnostico_especifico: null,
    data_abertura: opened, data_hora_encaminhado: null, data_hora_assumido: null,
    data_hora_analise: null, data_fechamento: null, data_final: null,
    ultima_atualizacao: null, data_inicio: null, data_hora_execucao: null,
    data_agenda: null, data_agenda_final: null, data_reservada: null,
    data_reagendar: null, data_prev_final: null, data_prazo_limite: null,
    id_tecnico: '4', id_atendente: '2', setor: '1', id_ticket: null,
    solucao: 'Ajuste registrado', justificativa_sla_atrasado: null,
    mensagem: 'Falha registrada', mensagem_resposta: 'Teste executado', collected_by: [],
    ...overrides,
  };
}

test('busca automaticamente todas as O.S. do cliente antes da abertura sem filtrar assunto', async () => {
  const calls: Array<Record<string, unknown>> = [];
  const rows = [
    historyOrder('38014', '3', '2026-10-19 09:00:00'),
    historyOrder('38279', '4', '2026-11-04 10:00:00'),
    historyOrder('38675', '5', '2026-11-27 13:00:00'),
    historyOrder('38694', '11', '2026-11-30 13:00:00'),
  ];
  const reader = new SupportAnalysisReader({
    execute: async (_id: string, _op: string, args: Record<string, unknown>) => { calls.push(args); return rows; },
  } as never, {} as never, { update: async () => undefined } as never);
  const primary = historyOrder('38694', '11', '2026-11-30 13:00:00');
  const result = await reader.listCustomerHistoryOrders('analysis-1', connection(), [primary]);

  assert.deepEqual(result.orders.map((order) => order.id), ['38014', '38279', '38675', '38694']);
  const filters = calls[0]['grid_param'] as Array<{ TB: string; OP: string; P: string; P2?: string }>;
  assert.deepEqual(filters[0], { TB: 'su_oss_chamado.id_cliente', OP: 'IN', P: '2070' });
  assert.equal(filters[1].TB, 'su_oss_chamado.data_abertura');
  assert.equal(filters.some((filter) => filter.TB === 'su_oss_chamado.id_assunto'), false);
  assert.equal(filters[1].P, '2026-10-01 00:00:00');
  assert.equal(filters[1].P2, '2026-11-30 23:59:59');
  assert.equal(result.orders.find((order) => order.id === '38675')?.id_assunto, '5');
});

test('vincula sequência real de exemplo à O.S. 38694 e separa a contagem principal', () => {
  const main = {
    connection_id: 'ixc-connection', connection_name: 'IXC', id: '38694', evidence_ref: 'CONN-001:38694',
    id_cliente: '2070', id_contrato_kit: '71', id_login: '82', data_abertura: '2026-11-30 13:00:00',
  } as AnalysisWorkOrder;
  const history = [
    historyOrder('38014', '3', '2026-10-19 09:00:00', { data_fechamento: '2026-10-19 10:00:00' }),
    historyOrder('38279', '4', '2026-11-04 10:00:00', { data_fechamento: '2026-11-04 11:00:00' }),
    historyOrder('38675', '5', '2026-11-27 13:00:00', { data_fechamento: '2026-11-29 10:00:00' }),
  ];
  const result = buildCustomerHistory([main], [{ connection_id: 'ixc-connection', orders: history, queried_rows: 3, deduplicated_rows: 0 }], new Map([
    ['ixc-connection', [
      { id: '3', name: 'LENTIDÃO', category: 'SUPORTE', source_type: null },
      { id: '4', name: 'SEM CONEXÃO', category: 'SUPORTE', source_type: null },
      { id: '5', name: 'SEM CONEXÃO', category: 'SUPORTE', source_type: null },
    ]],
  ]), 0);

  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].primary_order_id, '38694');
  assert.equal(result.records[0].id_cliente, '2070');
  assert.equal(result.records[0].window_start, '2026-10-01T13:00:00');
  assert.deepEqual(result.records[0].historical_orders.map((order) => order.id), ['38014', '38279', '38675']);
  assert.deepEqual(result.records[0].historical_orders.map((order) => order.assunto), ['LENTIDÃO', 'SEM CONEXÃO', 'SEM CONEXÃO']);
  assert.equal(result.records[0].historical_orders[2].initial_assessment, 'possible_recurrence');
  assert.equal(result.records[0].historical_orders[2].recurrence_window_days, 7);
  assert.equal(result.records[0].historical_orders[0].reopening_assessment, 'not_verifiable_without_status_events');
});

test('uma O.S. principal anterior do mesmo cliente pode integrar o histórico da seguinte', () => {
  const first = {
    connection_id: 'ixc-connection', connection_name: 'IXC', id: '100', evidence_ref: 'CONN-001:100',
    id_cliente: '2070', id_assunto: '11', id_contrato_kit: '71', id_login: '82', data_abertura: '2026-11-01 09:00:00',
  } as AnalysisWorkOrder;
  const second = {
    connection_id: 'ixc-connection', connection_name: 'IXC', id: '101', evidence_ref: 'CONN-001:101',
    id_cliente: '2070', id_assunto: '11', id_contrato_kit: '71', id_login: '82', data_abertura: '2026-11-15 09:00:00',
  } as AnalysisWorkOrder;
  const result = buildCustomerHistory([first, second], [
    { connection_id: 'ixc-connection', orders: [
      historyOrder('100', '11', '2026-11-01 09:00:00', { data_fechamento: '2026-11-02 10:00:00' }),
      historyOrder('101', '11', '2026-11-15 09:00:00'),
    ], queried_rows: 2, deduplicated_rows: 0 },
  ], new Map(), 0);

  assert.deepEqual(result.records.map((record) => record.historical_orders.map((order) => order.id)), [[], ['100']]);
});

test('ID de cliente ausente ou não numérico não é declarado como histórico completo', () => {
  const main = {
    connection_id: 'ixc-connection', connection_name: 'IXC', id: '200', evidence_ref: 'CONN-001:200',
    id_cliente: 'CLI-0001', id_assunto: '11', id_contrato_kit: null, id_login: null, data_abertura: '2026-11-15 09:00:00',
  } as AnalysisWorkOrder;
  const result = buildCustomerHistory([main], [
    { connection_id: 'ixc-connection', orders: [], queried_rows: 0, deduplicated_rows: 0 },
  ], new Map(), 0);

  assert.equal(result.records[0].collection_status, 'no_customer_id');
  assert.match(result.records[0].limitation ?? '', /id_cliente válido/);
  assert.equal(result.complete, false);
});

test('mesmo assunto, contrato e acesso não confundem instalação mesh com teste de sistema', () => {
  const main = {
    connection_id: 'ixc-connection', connection_name: 'IXC', id: '38713', evidence_ref: 'CONN-001:38713',
    id_cliente: '3415', id_assunto: '11', id_contrato_kit: '900', id_login: '901', data_abertura: '2026-12-03 10:00:00',
  } as AnalysisWorkOrder;
  const installation = historyOrder('38704', '11', '2026-12-01 08:00:00', {
    id_cliente: '3415', id_contrato_kit: '900', id_login: '901',
    mensagem: 'Instalação de equipamento mesh.', data_fechamento: '2026-12-05 16:00:00',
  });
  const result = buildCustomerHistory([main], [
    { connection_id: 'ixc-connection', orders: [installation], queried_rows: 1, deduplicated_rows: 0 },
  ], new Map(), 0);
  const prior = result.records[0].historical_orders[0];

  assert.equal(prior.id, '38704');
  assert.equal(prior.contract_access_match, 'compatible');
  assert.deepEqual(prior.contract_access_ids, ['id_contrato_kit', 'id_login']);
  assert.equal(prior.subject_relation, 'same_subject');
  assert.equal(prior.initial_assessment, 'uncertain');
  assert.equal(prior.recurrence_window_days, null);
  assert.equal(prior.reopening_assessment, 'not_verifiable_without_status_events');
});

test('não repete o histórico completo em cada parte de uma mensagem longa', () => {
  const historyRecord = {
    connection_id: 'ixc-connection', primary_order_id: '55', primary_order_ref: 'CONN-001:55',
    id_cliente: '2070', id_contrato_kit: '71', id_login: '82', window_start: '2026-10-01T13:00:00',
    window_end: '2026-11-30T13:00:00', collection_status: 'available', limitation: null,
    historical_orders: [{ id: '54', evidence_ref: 'CONN-001:54', id_cliente: '2070' }],
  };
  const evidence = {
    period: { year: 2026, month: 11, lookback_start: '2026-10-01', lookback_days: 60, lookahead_end: '2026-12-31' },
    customer_history: { records: [historyRecord] },
  } as never;
  const order = {
    id: '55', evidence_ref: 'CONN-001:55', connection_id: 'ixc-connection', connection_name: 'IXC',
    activity_in_month: { opened: true, closed: false, changed: false, planned: false },
  };

  const firstPart = buildOrderBatchPrompt('2026-11', evidence, [{ ...order, _part: '1/3' } as never]);
  const secondPart = buildOrderBatchPrompt('2026-11', evidence, [{ ...order, _part: '2/3' } as never]);

  assert.match(firstPart, /"customer_history":\[\{"connection_id":"ixc-connection"/);
  assert.match(secondPart, /"customer_history":\[\]/);
});
