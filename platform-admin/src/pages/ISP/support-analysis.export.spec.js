import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSupportAnalysisJsonPayload, buildSupportAnalysisMarkdown } from './support-analysis.export.js';

test('JSON externo único preserva IDs reais de conexão, cliente, O.S. e serviço', () => {
  const input = {
    year: 2026, month: 11, completed_at: '2026-12-17T13:00:00Z',
    ixc_connection_id: 'CONNECTION-UUID-PRIVATE', ixc_subject_id: '20', ixc_subject_name: 'Suporte',
    evidence: {
      schema_version: '2.3',
      connections: [
        { id: 'CONNECTION-EMPTY', name: 'Conexão sem O.S.', provider_key: 'ixc', subjects: [] },
        { id: 'CONNECTION-UUID-PRIVATE', name: 'Filial identificável', provider_key: 'ixc', subjects: [{ id: '20', name: 'Suporte', category: 'SUPORTE' }] },
      ],
      customers: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: '2070', cliente_ref: 'CLI-0001', order_ids: ['CONN-002:55'] }],
      customer_contracts: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: '2070', id_contrato: '72', connection_ref: 'CONN-002', cliente_ref: 'CLI-0001', contract_ref: 'CONTRATO-0001', plan_name: 'Plano Fibra', contract_status: 'A' }],
      orders: [{ connection_id: 'CONNECTION-UUID-PRIVATE', connection_name: 'Filial identificável', id: '55', id_cliente: '2070', id_assunto: '20', cliente_ref: 'CLI-0001', evidence_ref: 'CONN-002:55', id_contrato_kit: '71', id_login: '80', contract_kit_ref: 'CONTRATO-KIT-0001', access_login_ref: 'ACESSO-0001' }],
      customer_history: { lookback_days: 60, available: true, complete: true, queried_rows: 1, deduplicated_rows: 0, source_errors: 0, records: [{ connection_id: 'CONNECTION-UUID-PRIVATE', primary_order_id: '55', primary_order_ref: 'CONN-002:55', id_cliente: '2070', id_contrato_kit: '71', id_login: '80', window_start: '2026-09-06T09:00:00', window_end: '2026-11-05T09:00:00', collection_status: 'available', limitation: null, historical_orders: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id: '54', evidence_ref: 'CONN-002:54', id_cliente: '2070', id_assunto: '10', assunto: 'LENTIDÃO', id_contrato_kit: '71', id_login: '80', contract_access_match: 'compatible', contract_access_ids: ['id_contrato_kit', 'id_login'], subject_relation: 'different_subject', data_abertura: '2026-10-20', data_fechamento: '2026-10-20', status_atual: 'F', id_tecnico: '4', id_atendente: '2', setor: '1', mensagem: 'Lentidão', resposta: 'Normalizado', solucao: 'Ajuste', status_events_available: false, initial_assessment: 'possible_recurrence', recurrence_window_days: 7, symptom_match: 'not_assessed', reopening_assessment: 'not_verifiable_without_status_events' }] }] },
      cancellation_candidates: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: '2070', cliente_ref: 'CLI-0001' }],
      recurrence_candidates: [{ connection_id: 'CONNECTION-UUID-PRIVATE', customer_ref: 'CLI-0001' }],
    },
    report: {
      summary: 'Cliente CLI-0001 abriu a O.S. CONN-002:55.',
      order_reviews: [{ order_ref: 'CONN-002:55', problem_reported: 'Sem conexão' }],
      subject_totals: [{ connection_id: 'CONNECTION-UUID-PRIVATE', connection_name: 'Filial identificável', id_assunto: '20', assunto: 'Suporte', categoria: 'SUPORTE', quantidade: 1 }],
      cancellation_candidates: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: '2070', cliente_ref: 'CLI-0001' }],
      recurrence_candidates: [{ connection_id: 'CONNECTION-UUID-PRIVATE', customer_ref: 'CLI-0001' }],
    },
  };
  const payload = buildSupportAnalysisJsonPayload(input);
  const json = JSON.stringify(payload);

  assert.equal(json.includes('CONNECTION-UUID-PRIVATE'), true);
  assert.equal(json.includes('CUSTOMER-ID-PRIVATE'), false);
  assert.equal(json.includes('Filial identificável'), true);
  assert.equal(payload.evidence.orders[0].id, '55');
  assert.equal(payload.evidence.orders[0].id_cliente, '2070');
  assert.equal(payload.evidence.orders[0].id_contrato_kit, '71');
  assert.equal(payload.evidence.orders[0].id_login, '80');
  assert.equal(payload.evidence.orders[0].id_assunto, '20');
  assert.equal(payload.evidence.orders[0].connection_ref, 'CONNECTION-UUID-PRIVATE');
  assert.equal(payload.evidence.orders[0].evidence_ref, 'CONNECTION-UUID-PRIVATE:55');
  assert.equal(payload.evidence.orders[0].cliente_ref, 'CONNECTION-UUID-PRIVATE:2070');
  assert.equal(payload.evidence.connections[0].connection_ref, 'CONNECTION-EMPTY');
  assert.equal(payload.evidence.customers[0].id_cliente, '2070');
  assert.equal(payload.evidence.customer_history.records[0].historical_orders[0].id, '54');
  assert.equal(payload.evidence.customer_history.records[0].historical_orders[0].id_cliente, '2070');
  assert.equal(payload.evidence.customer_history.records[0].historical_orders[0].id_contrato_kit, '71');
  assert.equal(payload.evidence.customer_history.records[0].historical_orders[0].id_login, '80');
  assert.equal(payload.evidence.customer_history.records[0].primary_order_ref, 'CONNECTION-UUID-PRIVATE:55');
  assert.equal(payload.evidence.customers[0].cliente_ref, 'CONNECTION-UUID-PRIVATE:2070');
  assert.equal(payload.evidence.customer_contracts[0].contract_ref, 'CONNECTION-UUID-PRIVATE:72');
  assert.equal(payload.report.order_reviews[0].order_ref, 'CONNECTION-UUID-PRIVATE:55');
  assert.equal(payload.report.summary, 'Cliente CONNECTION-UUID-PRIVATE:2070 abriu a O.S. CONNECTION-UUID-PRIVATE:55.');
  assert.doesNotMatch(json, /\b(?:CLI|CONN|CONTRATO|ACESSO|TITULO)-\d{3,5}\b/);
  assert.equal(payload.evidence.orders.some((order) => order.id === '54'), false);
  assert.match(payload.instructions_for_external_ai, /IDs de cliente, O\.S\., contrato, acesso/);
});

test('Markdown informa atividade do mês, snapshot atual e limites de histórico', () => {
  const markdown = buildSupportAnalysisMarkdown({
    year: 2026, month: 11, completed_at: '2026-12-17T13:00:00Z', model: 'mini',
    evidence: {
      period: { year: 2026, month: 11, start: '2026-11-01', end: '2026-11-30', lookback_days: 90 },
      coverage: { connection_count: 1, subject_count: 1, monthly_order_count: 1, lookback_order_count: 0, client_count: 1, opened_in_month_count: 1, closed_in_month_count: 0, changed_in_month_count: 0, planned_in_month_count: 0, customer_history_order_count: 1 },
      connections: [{ id: 'CONNECTION-UUID-PRIVATE', name: 'Filial identificável', subjects: [] }],
      orders: [{
        connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: 'CUSTOMER-ID-PRIVATE', cliente_ref: 'CLI-0001',
        id: '55', evidence_ref: 'CONN-001:55', assunto: 'Suporte', id_assunto: '20', categoria: 'SUPORTE',
        data_abertura: '2026-11-05 08:00:00', status_atual: 'A', status_as_of: '2026-12-17T13:00:00Z',
        activity_in_month: { opened: true }, lifecycle_timeline: [{ source_field: 'data_abertura', timestamp: '2026-11-05 08:00:00' }],
        mensagem_sanitizada: 'Sem conexão', resposta_sanitizada: '',
      }],
      customer_contracts: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: 'CUSTOMER-ID-PRIVATE', id_contrato: '71', cliente_ref: 'CLI-0001', contract_ref: 'CONTRATO-0001', plan_name: 'Fibra', contract_status: 'A', internet_status: 'A' }],
      customer_history: { lookback_days: 60, available: true, complete: true, queried_rows: 1, records: [{ connection_id: 'CONNECTION-UUID-PRIVATE', primary_order_id: '55', primary_order_ref: 'CONN-001:55', id_cliente: '2070', id_contrato_kit: '71', id_login: '80', window_start: '2026-09-06T09:00:00', window_end: '2026-11-05T09:00:00', collection_status: 'available', limitation: null, historical_orders: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id: '54', evidence_ref: 'CONN-001:54', id_cliente: '2070', id_assunto: '10', assunto: 'LENTIDÃO', id_contrato_kit: '71', id_login: '80', contract_access_match: 'compatible', contract_access_ids: ['id_contrato_kit', 'id_login'], subject_relation: 'different_subject', data_abertura: '2026-10-20 09:00:00', data_fechamento: '2026-11-01 10:00:00', status_atual: 'F', id_tecnico: '4', id_atendente: '2', setor: '1', mensagem: 'Sem conexão', resposta: 'Sinal corrigido', solucao: 'Teste realizado', reopening_assessment: 'not_verifiable_without_status_events', initial_assessment: 'possible_recurrence', recurrence_window_days: 7 }] }] },
      availability: { status_events: { available: false, reason: 'Sem linhas históricas de status.' }, customer_history: { available: true, complete: true, reason: 'Histórico coletado.' } },
    },
    report: { summary: 'Resumo', subject_totals: [], cancellation_candidates: [], order_reviews: [], findings: [], cancellation_cases: [], data_gaps: [], customer_history_reviews: [{ primary_order_ref: 'CONN-001:55', historical_order_ref: 'CONN-001:54', classification: 'possible_recurrence', symptom_comparison: 'Sintoma compatível.', previous_resolution: 'Sinal corrigido.', evidence_summary: 'Mesmo contrato e acesso.', confidence: 'media' }] },
  });

  assert.match(markdown, /O\.S\. com atividade no mês/);
  assert.match(markdown, /Cliente IXC CUSTOMER-ID-PRIVATE/);
  assert.match(markdown, /Histórico anterior por cliente e serviço/);
  assert.match(markdown, /O\.S\. 54/);
  assert.match(markdown, /Mesmo contrato e acesso\./);
  assert.match(markdown, /Sem linhas históricas de status/);
  assert.equal(markdown.includes('CUSTOMER-ID-PRIVATE'), true);
  assert.equal(markdown.includes('Filial identificável (CONNECTION-UUID-PRIVATE)'), true);
  assert.equal(markdown.includes('CLI-0001'), false);
});
