import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSupportAnalysisJsonPayload } from './support-analysis.export.js';

const baseSource = {
  id: '38694', id_cliente: '2070', id_assunto: '11', id_contrato_kit: '71', id_login: '82',
  status: 'A', data_abertura: '30/11/2026 13:00:00', mensagem: 'Sem conexão',
  mensagem_resposta: 'Sinal restabelecido', id_su_diagnostico: '5',
};

test('JSON v3 mantém IDs reais, campos originais e histórico único com vínculos separados', () => {
  const input = {
    year: 2026, month: 11, completed_at: '2026-12-18T18:00:00.000Z',
    ixc_connection_id: 'IXC-CONN-REAL', ixc_subject_id: '11', ixc_subject_name: 'OUTROS ASSUNTOS',
    evidence: {
      schema_version: '3.0', timezone: 'America/Sao_Paulo',
      generated_at: '2026-12-18T18:00:00.000Z', filters: { extraction_cutoff_at: '2026-12-18T18:00:00.000Z' },
      period: {
        year: 2026, month: 11, start: '2026-11-01', end: '2026-11-30', end_exclusive: '2026-12-01',
        covered_start: '2026-11-01', covered_end: '2026-11-30', query_end_exclusive: '2026-12-01', period_complete: true,
      },
      coverage: {
        complete: true, queried_rows: 32, deduplicated_rows: 8, errors: 0,
        subject_catalog_errors: 0, current_status_counts: { A: 1, F: 1 }, open_at_extraction_count: 1,
      },
      orders: [
        {
          connection_id: 'IXC-CONN-REAL', connection_name: 'IXC Newnet', id: '38694', id_cliente: '2070',
          id_contrato_kit: '71', id_login: '82', id_assunto: '11', status: 'A', source_fields: baseSource,
          field_availability: { id: 'present', id_cliente: 'present', id_login: 'present', id_su_diagnostico: 'present' },
          activity_in_month: { opened: true, closed: false, changed_fields: [], planned_fields: [] },
        },
        {
          connection_id: 'IXC-CONN-REAL', connection_name: 'IXC Newnet', id: '38700', id_cliente: '2070',
          id_contrato_kit: '71', id_login: '82', id_assunto: '11', status: 'F',
          source_fields: { id: '38700', id_cliente: '2070', id_assunto: '11', status: 'F', data_hora_analise: '10/11/2026 12:00:00' },
          field_availability: { id: 'present', id_cliente: 'present', data_hora_analise: 'present' },
          activity_in_month: { opened: false, closed: false, changed_fields: ['data_hora_analise'], planned_fields: [] },
        },
      ],
      all_subject_catalogs: [{
        connection_id: 'IXC-CONN-REAL', collection_status: 'complete', limitation: null,
        subjects: [{ id: '11', name: 'OUTROS ASSUNTOS', source_fields: { id: '11', assunto: 'OUTROS ASSUNTOS' } }],
      }],
      customer_history: {
        available: true, complete: true, queried_rows: 4, deduplicated_rows: 0, source_errors: 0,
        records: [
          {
            connection_id: 'IXC-CONN-REAL', primary_order_id: '38694', primary_id_cliente: '2070',
            primary_data_abertura: '30/11/2026 13:00:00', window_start: '2026-10-01T13:00:00',
            window_end: '2026-12-18', extraction_cutoff_at: '2026-12-18T18:00:00.000Z',
            extraction_date_through: '2026-12-18', collection_status: 'available', limitation: null,
            historical_orders: [{
              connection_id: 'IXC-CONN-REAL', id: '38014', id_cliente: '2070', id_assunto: '3',
              id_contrato_kit: '71', id_login: '82', data_abertura: '19/10/2026 09:00:00',
              status_atual: 'F', relation_to_primary: 'opened_before_primary', days_from_primary_opening: -42,
              source_fields: { id: '38014', id_cliente: '2070', id_assunto: '3', status: 'F', mensagem: 'Lentidão' },
              field_availability: { id: 'present', id_cliente: 'present', mensagem: 'present' },
            }],
          },
          {
            connection_id: 'IXC-CONN-REAL', primary_order_id: '38700', primary_id_cliente: '2070',
            primary_data_abertura: '10/11/2026 12:00:00', window_start: '2026-09-11T12:00:00',
            window_end: '2026-12-18', extraction_cutoff_at: '2026-12-18T18:00:00.000Z',
            extraction_date_through: '2026-12-18', collection_status: 'available', limitation: null,
            historical_orders: [{
              connection_id: 'IXC-CONN-REAL', id: '38694', id_cliente: '2070', id_assunto: '11',
              id_contrato_kit: '71', id_login: '82', data_abertura: '30/11/2026 13:00:00',
              status_atual: 'A', relation_to_primary: 'opened_after_primary', days_from_primary_opening: 20,
              source_fields: baseSource, field_availability: { id: 'present' },
            }],
          },
        ],
      },
      structure_orders: [{
        connection_id: 'IXC-CONN-REAL', connection_name: 'IXC Newnet',
        source_fields: { id: '39005', id_cliente: '2', id_assunto: '11', id_estrutura: '44', mensagem: 'POP Marques' },
        field_availability: { id: 'present', id_cliente: 'present', id_estrutura: 'present' },
      }],
      structure_collection: { available: true, queried_rows: 1, deduplicated_rows: 0, source_errors: 0, limitation: null },
    },
  };
  const payload = buildSupportAnalysisJsonPayload(input);
  const json = JSON.stringify(payload);

  assert.equal(payload.schema, 'newnet-ixc-support-collection/3.0');
  assert.equal(payload.metadados_da_coleta.schema_original_da_execucao, '3.0');
  assert.equal(payload.ordens_principais.length, 2);
  assert.equal(payload.ordens_principais[0].id_os, '38694');
  assert.equal(payload.ordens_principais[0].id_cliente, '2070');
  assert.equal(payload.ordens_principais[0].id_contrato_kit, '71');
  assert.equal(payload.ordens_principais[0].id_login, '82');
  assert.equal(payload.ordens_principais[0].id_diagnostico, '5');
  assert.equal(payload.ordens_principais[0].campos_originais.mensagem, 'Sem conexão');
  assert.equal(payload.historico_clientes.registros_unicos.length, 1);
  assert.equal(payload.historico_clientes.registros_unicos[0].id_os, '38014');
  assert.equal(payload.historico_clientes.registros_que_tambem_constam_em_ordens_principais[0].id_os, '38694');
  assert.equal(payload.vinculos_entre_os.length, 2);
  assert.equal(payload.dados_de_estrutura.registros_completos[0].id_cliente, '2');
  assert.equal(payload.dados_de_estrutura.registros_completos[0].campos_originais.id_estrutura, '44');
  assert.equal(payload.filtros_e_cobertura.quantidade_os_com_outros_marcos_no_periodo, 1);
  assert.equal(payload.filtros_e_cobertura.cobertura_completa, true);
  assert.equal(json.includes('CLI-0001'), false);
  assert.equal(json.includes('CONTRATO-0001'), false);
});

test('exportação antiga não se apresenta como cobertura completa do v3', () => {
  const payload = buildSupportAnalysisJsonPayload({
    year: 2026, month: 11, evidence: {
      schema_version: '2.3', period: { year: 2026, month: 11, start: '2026-11-01', end: '2026-11-30' },
      coverage: { complete: true }, orders: [], customer_history: { records: [] },
    },
  });
  assert.equal(payload.metadados_da_coleta.schema_original_da_execucao, '2.3');
  assert.equal(payload.filtros_e_cobertura.cobertura_completa, false);
  assert.match(payload.limitacoes_da_coleta[0], /esquema 2\.3/);
});
