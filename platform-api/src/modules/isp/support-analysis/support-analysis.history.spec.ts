import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { Connection } from '@prisma/client';
import { SupportAnalysisReader } from './support-analysis.reader';
import { buildCustomerHistory } from './support-analysis.history';
import { AnalysisWorkOrder } from './support-analysis.helpers';
import { SafeIxcOrder } from './support-analysis.types';

const cutoff = '2026-12-18T18:00:00.000Z';

function connection() {
  return { id: 'ixc-connection', name: 'IXC', provider_key: 'ixc' } as unknown as Connection;
}

function sourceOrder(id: string, subjectId: string, opened: string, overrides: Record<string, unknown> = {}) {
  return {
    id, id_cliente: '2070', id_assunto: subjectId, status: 'F',
    id_contrato_kit: '71', id_login: '82', data_abertura: opened,
    data_fechamento: null, data_final: null, mensagem: `Registro ${id}`,
    mensagem_resposta: 'Resposta IXC', solucao: 'Ação registrada',
    id_tecnico: '4', id_atendente: '2', setor: '1', ...overrides,
  };
}

function primaryOrder(id: string, opened: string): AnalysisWorkOrder {
  return {
    connection_id: 'ixc-connection', connection_name: 'IXC', id,
    evidence_ref: `ixc-connection:${id}`, id_cliente: '2070', id_assunto: '11',
    id_contrato_kit: '71', id_login: '82', data_abertura: opened,
  } as AnalysisWorkOrder;
}

test('consulta todos os assuntos por ID real do cliente na janela padrão de 60 dias e até a data local da coleta', async () => {
  const calls: Array<Record<string, unknown>> = [];
  const rows = [
    sourceOrder('38014', '3', '19/10/2026 09:00:00'),
    sourceOrder('38279', '4', '04/11/2026 10:00:00'),
    sourceOrder('38675', '5', '27/11/2026 13:00:00'),
    sourceOrder('38694', '11', '30/11/2026 13:00:00'),
    sourceOrder('39000', '8', '12/12/2026 08:00:00'),
  ];
  const reader = new SupportAnalysisReader({
    execute: async (_id: string, _operation: string, args: Record<string, unknown>) => { calls.push(args); return rows; },
  } as never, {} as never, { update: async () => undefined } as never);
  const result = await reader.listCustomerHistoryOrders('analysis-1', connection(), [
    { id: '38694', id_cliente: '2070', data_abertura: '30/11/2026 13:00:00' } as SafeIxcOrder,
  ], cutoff);

  const filters = calls[0]['grid_param'] as Array<{ TB: string; OP: string; P: string; P2?: string }>;
  assert.deepEqual(filters[0], { TB: 'su_oss_chamado.id_cliente', OP: 'IN', P: '2070' });
  assert.equal(filters[1].TB, 'su_oss_chamado.data_abertura');
  assert.equal(filters[1].OP, 'BE');
  assert.equal(filters[1].P, '2026-10-01 00:00:00');
  assert.equal(filters[1].P2, '2026-12-18 23:59:59');
  assert.equal(filters.some((filter) => filter.TB === 'su_oss_chamado.id_assunto'), false);
  assert.deepEqual(result.orders.map((order) => order.id), ['38014', '38279', '38675', '38694', '39000']);

  const catalog = new Map([['ixc-connection', [
    { id: '3', name: 'LENTIDÃO', source_type: null, source_fields: { id: '3', assunto: 'LENTIDÃO' } },
    { id: '4', name: 'SEM CONEXÃO', source_type: null, source_fields: { id: '4', assunto: 'SEM CONEXÃO' } },
    { id: '5', name: 'SEM CONEXÃO', source_type: null, source_fields: { id: '5', assunto: 'SEM CONEXÃO' } },
    { id: '8', name: 'INSTALAÇÃO', source_type: null, source_fields: { id: '8', assunto: 'INSTALAÇÃO' } },
  ]]]);
  const history = buildCustomerHistory([primaryOrder('38694', '30/11/2026 13:00:00')], [
    { connection_id: 'ixc-connection', orders: result.orders, queried_rows: result.queried_rows, deduplicated_rows: result.deduplicated_rows },
  ], catalog, 0, cutoff);
  const linked = history.records[0];

  assert.equal(history.complete, true);
  assert.equal(linked.primary_order_id, '38694');
  assert.equal(linked.id_cliente, '2070');
  assert.equal(linked.window_start, '2026-10-01T13:00:00');
  assert.equal(linked.extraction_date_through, '2026-12-18');
  assert.deepEqual(linked.historical_orders.map((order) => order.id), ['38014', '38279', '38675', '39000']);
  assert.equal(linked.historical_orders[3].relation_to_primary, 'opened_after_primary');
  assert.equal(linked.historical_orders[3].id_assunto, '8');
  assert.equal(linked.historical_orders[3].id_contrato_kit, '71');
  assert.equal(linked.historical_orders[3].id_login, '82');
  assert.equal('initial_assessment' in linked.historical_orders[0], false);
});

test('uma O.S. histórica única pode ser ligada a várias O.S. principais sem classificação', () => {
  const first = primaryOrder('100', '01/11/2026 09:00:00');
  const second = primaryOrder('101', '15/11/2026 09:00:00');
  const rows = [
    sourceOrder('100', '11', '01/11/2026 09:00:00'),
    sourceOrder('101', '11', '15/11/2026 09:00:00'),
  ].map((row) => ({
    ...row,
    source_fields: row,
    id: String(row['id']), id_cliente: '2070', id_assunto: String(row['id_assunto']),
    id_contrato_kit: '71', id_login: '82', data_abertura: String(row['data_abertura']),
    data_fechamento: null, status: 'F', id_tecnico: '4', id_atendente: '2', setor: '1',
    mensagem: '', mensagem_resposta: '', solucao: null,
  })) as unknown as SafeIxcOrder[];
  const result = buildCustomerHistory([first, second], [
    { connection_id: 'ixc-connection', orders: rows, queried_rows: 2, deduplicated_rows: 0 },
  ], new Map(), 0, cutoff);

  assert.deepEqual(result.records.map((record) => record.historical_orders.map((order) => order.id)), [['101'], ['100']]);
  assert.equal(result.records.reduce((sum, record) => sum + record.linked_historical_order_count, 0), 2);
  assert.equal(result.records[1].historical_orders[0].id_cliente, '2070');
});

test('ID de cliente ou abertura sem formato utilizável deixa a limitação visível', () => {
  const main = {
    ...primaryOrder('200', '15/11/2026 09:00:00'), id_cliente: 'ID-SEM-ORIGEM',
  } as AnalysisWorkOrder;
  const result = buildCustomerHistory([main], [
    { connection_id: 'ixc-connection', orders: [], queried_rows: 0, deduplicated_rows: 0 },
  ], new Map(), 0, cutoff);

  assert.equal(result.records[0].collection_status, 'no_customer_id');
  assert.match(result.records[0].limitation ?? '', /id_cliente válido/);
  assert.equal(result.complete, false);
});
