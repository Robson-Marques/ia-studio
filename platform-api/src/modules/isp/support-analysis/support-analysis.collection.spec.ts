import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { Connection } from '@prisma/client';
import { SupportAnalysisReader } from './support-analysis.reader';
import { reusableSupportEvidence } from './support-analysis.compat';
import { buildEvidence, monthBounds } from './support-analysis.helpers';
import { SafeIxcOrder } from './support-analysis.types';

function fakeConnection() {
  return { id: 'conn-1', name: 'IXC Newnet', provider_key: 'ixc' } as unknown as Connection;
}

function fakeOrder(id: string, overrides: Partial<SafeIxcOrder> = {}): SafeIxcOrder {
  return {
    id, id_cliente: null, id_assunto: '20', status: 'A', status_conexao: null, status_assinatura: null,
    status_sla: null, status_pesquisa_satisfacao: null, tipo: null, subject_type: null,
    origem_os_aberta: null, id_contrato_kit: null, id_login: null, id_estrutura: null,
    id_su_diagnostico: null, id_diagnostico_especifico: null,
    data_abertura: null, data_hora_encaminhado: null, data_hora_assumido: null,
    data_hora_analise: null, data_fechamento: null, data_final: null,
    ultima_atualizacao: null, data_inicio: null, data_hora_execucao: null,
    data_agenda: null, data_agenda_final: null, data_reservada: null,
    data_reagendar: null, data_prev_final: null, data_prazo_limite: null,
    id_tecnico: null, id_atendente: null, setor: null, id_ticket: null,
    solucao: null, justificativa_sla_atrasado: null,
    mensagem: '', mensagem_resposta: '', collected_by: [],
    ...overrides,
  };
}

test('varre todas as páginas por marcos, deduplica IDs e mantém filtro de status atual', async () => {
  const calls: Array<{ table: string; page: string; field: string }> = [];
  const connections = {
    execute: async (_id: string, _operation: string, args: Record<string, unknown>) => {
      const grid = args['grid_param'] as Array<{ TB: string; OP: string; P: string }>;
      const fieldFilter = grid.find((item) => item.TB.startsWith('su_oss_chamado.') && item.TB !== 'su_oss_chamado.id_assunto');
      const field = fieldFilter?.TB.split('.').at(-1) ?? 'status_non_final';
      const page = String(args['page']);
      calls.push({ table: String(args['tabela']), page, field });
      const row = (id: number, dateField: string) => ({
        id: String(id), id_cliente: '10', id_assunto: '20', status: 'A', tipo: 'C',
        [dateField]: '05/11/2026 10:00:00',
      });
      if (field === 'data_abertura') {
        if (page === '1') return Array.from({ length: 500 }, (_, i) => row(i + 1, field));
        return page === '2' ? [row(501, field)] : [];
      }
      if (field === 'status') return [row(1, 'data_abertura')];
      return field === 'status_non_final' ? [row(1, 'data_abertura')] : [row(1, field)];
    },
  };
  const updates: unknown[] = [];
  const repository = { update: async (...args: unknown[]) => { updates.push(args); } };
  const reader = new SupportAnalysisReader(connections as never, {} as never, repository as never);
  const result = await reader.listRelevantOrders('analysis-1', fakeConnection(), {
    id: '20', name: 'Suporte', category: 'SUPORTE', source_type: null,
  }, '2026-11-01', '2026-12-01');

  assert.equal(result.orders.length, 501);
  assert.equal(result.queried_rows, 516);
  assert.equal(result.deduplicated_rows, 15);
  assert.ok(result.orders.find((order) => order.id === '1')?.collected_by.includes('status_non_final'));
  assert.ok(calls.some((call) => call.field === 'data_abertura' && call.page === '2'));
  assert.ok(updates.length >= 16);
});

test('cliente_contrato consulta clientes selecionados e projeta snapshot sem dados pessoais', async () => {
  const calls: Record<string, unknown>[] = [];
  const connections = {
    execute: async (_id: string, _operation: string, args: Record<string, unknown>) => {
      calls.push(args);
      return args['tabela'] === 'cliente_contrato'
        ? [{ id: '88', id_cliente: '27', contrato: 'Plano Fibra 600', status: 'A', status_internet: 'A', data_ativacao: '10/01/2025 09:00:00', cpf: 'NAO PROJETAR' }]
        : [];
    },
  };
  const reader = new SupportAnalysisReader(connections as never, {} as never, { update: async () => undefined } as never);
  const result = await reader.listCustomerContracts('analysis-2', fakeConnection(), ['27']);
  const filter = (calls[0]['grid_param'] as Array<{ TB: string; OP: string; P: string }>)[0];

  assert.deepEqual(filter, { TB: 'cliente_contrato.id_cliente', OP: 'IN', P: '27' });
  assert.equal(result.queried_rows, 1);
  assert.deepEqual(result.contracts, [{
    id: '88', id_cliente: '27', plan_name: 'Plano Fibra 600', contract_status: 'A',
    internet_status: 'A', activation_date: '10/01/2025 09:00:00',
  }]);
  await assert.rejects(
    () => reader.listCustomerContracts('analysis-2', fakeConnection(), ['0']),
    /id_cliente IXC válido/,
  );
});

test('evidência anterior pode continuar sem nova coleta IXC', () => {
  const legacy = {
    period: { year: 2026, month: 11, start: '2026-11-01', end: '2026-11-30', lookback_start: '2026-08-03', lookback_days: 90 },
    coverage: { connection_count: 1, subject_count: 1, order_count: 1, client_count: 1, monthly_order_count: 1, lookback_order_count: 0 },
    connections: [{ id: 'conn-legacy', name: 'Filial privada', provider_key: 'ixc', subjects: [{ id: '20', name: 'Suporte', category: 'SUPORTE' }] }],
    customers: [{ connection_id: 'conn-legacy', id_cliente: '123', cliente_ref: 'CLI-0001', order_ids: ['CONN-001:9'] }],
    by_date: [{ date: '2026-11-20', order_ids: ['CONN-001:9'] }],
    cancellation_candidates: [],
    orders: [{
      connection_id: 'conn-legacy', connection_name: 'Filial privada', id: '9', evidence_ref: 'CONN-001:9',
      id_cliente: '123', cliente_ref: 'CLI-0001', id_assunto: '20', assunto: 'Suporte', categoria: 'SUPORTE',
      data_abertura: '01/11/2026 09:00:00', data_fechamento: '20/11/2026 09:00:00', data_final: null,
      id_tecnico: '45', setor: '7', id_ticket: null,
      mensagem_sanitizada: 'Sem conexão', resposta_sanitizada: 'Sinal corrigido',
    }],
  };
  const upgraded = reusableSupportEvidence(legacy);
  assert.ok(upgraded);
  assert.equal(upgraded.schema_version, '2.0');
  assert.equal(upgraded.orders[0].analysis_included, true);
  assert.equal(upgraded.orders[0].activity_in_month.closed, true);
  assert.equal(upgraded.orders[0].status_events, null);
  assert.equal(upgraded.orders[0].id_tecnico_ref, 'COLAB-0001');
  assert.equal(upgraded.generated_at, 'não registrado na evidência anterior');
});

test('JSON 2.3 mantém O.S. por datas, marcos, contratos e lacunas explícitas', () => {
  assert.ok(monthBounds(2026, 1, 60).lookback_start < '2026-01-01');
  assert.equal(monthBounds(2026, 11, 30).lookback_start, '2026-10-02');
  const connection = fakeConnection();
  const sources = [{
    connection: { id: 'conn-0', name: 'IXC sem O.S.', provider_key: 'ixc' } as unknown as Connection,
    subjects: [],
  }, {
    connection,
    subjects: [
      { id: '20', name: 'Suporte', category: 'SUPORTE' as const, source_type: null },
      { id: '30', name: 'Cancelamento', category: 'CANCELAMENTO' as const, source_type: null },
    ],
  }];
  const rawOrders = [
    { connection_id: 'conn-1', connection_name: connection.name, subject_name: 'Suporte', category: 'SUPORTE' as const, order: fakeOrder('1', {
      id_cliente: '10', id_assunto: '20', status: 'F', data_abertura: '20/10/2026 09:00:00',
      data_hora_assumido: '02/11/2026 09:30:00', data_final: '06/11/2026 11:00:00', data_fechamento: '06/11/2026 11:05:00',
      mensagem: 'Falha no acesso, ligue 11999998888 ou cliente@example.com', mensagem_resposta: 'Fonte substituída',
    }) },
    { connection_id: 'conn-1', connection_name: connection.name, subject_name: 'Suporte', category: 'SUPORTE' as const, order: fakeOrder('2', {
      id_cliente: '10', id_assunto: '20', status: 'A', data_abertura: '03/11/2026 09:00:00',
      data_hora_assumido: '04/11/2026 09:00:00', collected_by: ['data_abertura', 'data_hora_assumido', 'status_non_final'],
    }) },
    { connection_id: 'conn-1', connection_name: connection.name, subject_name: 'Suporte', category: 'SUPORTE' as const, order: fakeOrder('3', {
      id_cliente: '10', id_assunto: '20', status: 'F', data_abertura: '08/11/2026 09:00:00',
    }) },
    { connection_id: 'conn-1', connection_name: connection.name, subject_name: 'Cancelamento', category: 'CANCELAMENTO' as const, order: fakeOrder('4', {
      id_cliente: '10', id_assunto: '30', status: 'F', data_abertura: '12/11/2026 09:00:00', data_fechamento: '15/11/2026 09:00:00',
    }) },
    { connection_id: 'conn-1', connection_name: connection.name, subject_name: 'Cancelamento', category: 'CANCELAMENTO' as const, order: fakeOrder('8', {
      id_cliente: '99', id_assunto: '30', status: 'A', data_abertura: '18/11/2026 09:00:00',
    }) },
    { connection_id: 'conn-1', connection_name: connection.name, subject_name: 'Suporte', category: 'SUPORTE' as const, order: fakeOrder('5', {
      tipo: null, id_estrutura: '77', data_abertura: '13/11/2026 09:00:00',
    }) },
    { connection_id: 'conn-1', connection_name: connection.name, subject_name: 'Teste interno', category: 'OUTROS' as const, order: fakeOrder('6', {
      tipo: 'teste', data_abertura: '14/11/2026 09:00:00',
    }) },
    { connection_id: 'conn-1', connection_name: connection.name, subject_name: 'Outros', category: 'OUTROS' as const, order: fakeOrder('7', {
      data_abertura: '14/11/2026 09:00:00',
    }) },
  ];
  const built = buildEvidence(2026, 11, 90, sources, rawOrders, {
    queried_rows: 50, deduplicated_rows: 3,
    contract_snapshots: [{ connection_id: 'conn-1', connection_name: connection.name, contract: {
      id: 'CT-88', id_cliente: '10', plan_name: 'Plano Fibra 600', contract_status: 'A',
      internet_status: 'A', activation_date: '10/01/2025 09:00:00',
    } }],
    contract_rows_queried: 1, contract_source_errors: 0,
  });
  const byId = new Map(built.workOrders.map((order) => [order.id, order]));

  assert.equal(built.evidence.schema_version, '2.3');
  assert.equal(built.evidence.customer_history.lookback_days, 60);
  assert.equal(built.evidence.customer_history.records.length, 0);
  assert.equal(byId.get('1')?.evidence_ref, 'conn-1:1');
  assert.equal(byId.get('1')?.activity_in_month.opened, false);
  assert.equal(byId.get('1')?.activity_in_month.closed, true);
  assert.deepEqual(byId.get('1')?.lifecycle_timeline.map((item) => item.source_field).slice(0, 2), ['data_abertura', 'data_hora_assumido']);
  assert.equal(byId.get('2')?.activity_in_month.changed, true);
  assert.equal(byId.get('2')?.status_at_period_end, null);
  assert.equal(byId.get('5')?.entity_type, 'infrastructure');
  assert.equal(byId.get('6')?.entity_type, 'test');
  assert.equal(byId.get('7')?.entity_type, 'unknown');
  assert.equal(byId.get('1')?.status_events, null);
  assert.equal(built.evidence.availability.status_events.available, false);
  assert.equal(built.evidence.customer_contracts[0].cliente_ref, byId.get('1')?.cliente_ref);
  assert.equal(built.evidence.customer_contracts[0].contract_ref, 'conn-1:CT-88');
  assert.equal(byId.get('1')?.cliente_ref, 'conn-1:10');
  assert.equal(byId.get('1')?.mensagem_sanitizada.includes('cliente@example.com'), false);
  assert.equal(byId.get('1')?.mensagem_sanitizada.includes('11999998888'), false);
  const openCancellation = built.evidence.cancellation_candidates.find((item) => item.cancellation_order_id.endsWith(':8'));
  assert.equal(openCancellation?.cancellation_date, null);
  assert.deepEqual(openCancellation?.preceding_order_ids, []);
  assert.equal(built.evidence.coverage.complete, false);
});
