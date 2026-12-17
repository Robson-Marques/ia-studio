import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSupportAnalysisJsonPayload, buildSupportAnalysisMarkdown } from './support-analysis.export.js';

test('JSON externo pseudonimiza cliente e conexão e preserva IDs de O.S./assunto', () => {
  const input = {
    year: 2026, month: 11, completed_at: '2026-12-17T13:00:00Z',
    ixc_connection_id: 'CONNECTION-UUID-PRIVATE', ixc_subject_id: '20', ixc_subject_name: 'Suporte',
    evidence: {
      schema_version: '2.1',
      connections: [
        { id: 'CONNECTION-EMPTY', name: 'Conexão sem O.S.', provider_key: 'ixc', subjects: [] },
        { id: 'CONNECTION-UUID-PRIVATE', name: 'Filial identificável', provider_key: 'ixc', subjects: [{ id: '20', name: 'Suporte', category: 'SUPORTE' }] },
      ],
      customers: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: 'CUSTOMER-ID-PRIVATE', cliente_ref: 'CLI-0001', order_ids: ['CONN-002:55'] }],
      customer_contracts: [{ connection_ref: 'CONN-002', cliente_ref: 'CLI-0001', contract_ref: 'CONTRATO-0001', plan_name: 'Plano Fibra', contract_status: 'A' }],
      orders: [{ connection_id: 'CONNECTION-UUID-PRIVATE', connection_name: 'Filial identificável', id: '55', id_cliente: 'CUSTOMER-ID-PRIVATE', id_assunto: '20', cliente_ref: 'CLI-0001', evidence_ref: 'CONN-002:55' }],
      cancellation_candidates: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: 'CUSTOMER-ID-PRIVATE', cliente_ref: 'CLI-0001' }],
      recurrence_candidates: [{ connection_id: 'CONNECTION-UUID-PRIVATE', customer_ref: 'CLI-0001' }],
    },
    report: {
      subject_totals: [{ connection_id: 'CONNECTION-UUID-PRIVATE', connection_name: 'Filial identificável', id_assunto: '20', assunto: 'Suporte', categoria: 'SUPORTE', quantidade: 1 }],
      cancellation_candidates: [{ connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: 'CUSTOMER-ID-PRIVATE', cliente_ref: 'CLI-0001' }],
      recurrence_candidates: [{ connection_id: 'CONNECTION-UUID-PRIVATE', customer_ref: 'CLI-0001' }],
    },
  };
  const payload = buildSupportAnalysisJsonPayload(input);
  const json = JSON.stringify(payload);

  assert.equal(json.includes('CONNECTION-UUID-PRIVATE'), false);
  assert.equal(json.includes('CUSTOMER-ID-PRIVATE'), false);
  assert.equal(json.includes('Filial identificável'), false);
  assert.equal(payload.evidence.orders[0].id, '55');
  assert.equal(payload.evidence.orders[0].id_assunto, '20');
  assert.equal(payload.evidence.orders[0].connection_ref, 'CONN-002');
  assert.equal(payload.evidence.connections[0].connection_ref, 'CONN-001');
  assert.equal(payload.evidence.customers[0].cliente_ref, 'CLI-0001');
});

test('Markdown informa atividade do mês, snapshot atual e limites de histórico', () => {
  const markdown = buildSupportAnalysisMarkdown({
    year: 2026, month: 11, completed_at: '2026-12-17T13:00:00Z', model: 'mini',
    evidence: {
      period: { year: 2026, month: 11, start: '2026-11-01', end: '2026-11-30', lookback_days: 90 },
      coverage: { connection_count: 1, subject_count: 1, monthly_order_count: 1, lookback_order_count: 0, client_count: 1, opened_in_month_count: 1, closed_in_month_count: 0, changed_in_month_count: 0, planned_in_month_count: 0 },
      connections: [{ id: 'CONNECTION-UUID-PRIVATE', name: 'Filial identificável', subjects: [] }],
      orders: [{
        connection_id: 'CONNECTION-UUID-PRIVATE', id_cliente: 'CUSTOMER-ID-PRIVATE', cliente_ref: 'CLI-0001',
        id: '55', evidence_ref: 'CONN-001:55', assunto: 'Suporte', id_assunto: '20', categoria: 'SUPORTE',
        data_abertura: '2026-11-05 08:00:00', status_atual: 'A', status_as_of: '2026-12-17T13:00:00Z',
        activity_in_month: { opened: true }, lifecycle_timeline: [{ source_field: 'data_abertura', timestamp: '2026-11-05 08:00:00' }],
        mensagem_sanitizada: 'Sem conexão', resposta_sanitizada: '',
      }],
      customer_contracts: [{ cliente_ref: 'CLI-0001', contract_ref: 'CONTRATO-0001', plan_name: 'Fibra', contract_status: 'A', internet_status: 'A' }],
      availability: { status_events: { available: false, reason: 'Sem linhas históricas de status.' } },
    },
    report: { summary: 'Resumo', subject_totals: [], cancellation_candidates: [], order_reviews: [], findings: [], cancellation_cases: [], data_gaps: [] },
  });

  assert.match(markdown, /O\.S\. com atividade no mês/);
  assert.match(markdown, /CLI-0001/);
  assert.match(markdown, /Sem linhas históricas de status/);
  assert.equal(markdown.includes('CUSTOMER-ID-PRIVATE'), false);
  assert.equal(markdown.includes('Filial identificável'), false);
});
