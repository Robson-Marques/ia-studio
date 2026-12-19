import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { Connection } from '@prisma/client';
import { SupportAnalysisReader } from './support-analysis.reader';
import { reusableSupportCheckpoint, reusableSupportEvidence } from './support-analysis.compat';
import { buildEvidence } from './support-analysis.helpers';
import { SafeIxcOrder } from './support-analysis.types';

function connection() {
  return { id: 'ixc-connection', name: 'IXC Newnet', provider_key: 'ixc' } as unknown as Connection;
}

function order(id: string, overrides: Partial<SafeIxcOrder> = {}): SafeIxcOrder {
  return {
    id, id_cliente: '2070', id_assunto: '11', status: 'A', status_conexao: null,
    status_assinatura: null, status_sla: null, status_pesquisa_satisfacao: null,
    tipo: 'C', subject_type: null, origem_os_aberta: null,
    id_contrato_kit: '71', id_login: '82', id_estrutura: null,
    id_su_diagnostico: null, id_diagnostico_especifico: null,
    data_abertura: '05/11/2026 10:00:00', data_hora_encaminhado: null,
    data_hora_assumido: null, data_hora_analise: null, data_fechamento: null,
    data_final: null, ultima_atualizacao: null, data_inicio: null,
    data_hora_execucao: null, data_agenda: null, data_agenda_final: null,
    data_reservada: null, data_reagendar: null, data_prev_final: null,
    data_prazo_limite: null, id_tecnico: '4', id_atendente: '2', setor: '1',
    id_ticket: null, solucao: null, justificativa_sla_atrasado: null,
    mensagem: 'Falha de acesso', mensagem_resposta: '', collected_by: [],
    source_fields: {
      id, id_cliente: '2070', id_assunto: '11', id_contrato_kit: '71', id_login: '82',
      status: 'A', data_abertura: '05/11/2026 10:00:00', mensagem: 'Falha de acesso',
      senha: 'segredo',
    },
    ...overrides,
  };
}

test('consulta cada marco disponível e deduplica a mesma O.S. retornada por filtros distintos', async () => {
  const calls: Array<{ field: string; filters: Array<{ TB: string; OP: string; P: string }> }> = [];
  const connections = {
    execute: async (_id: string, _operation: string, args: Record<string, unknown>) => {
      const filters = args['grid_param'] as Array<{ TB: string; OP: string; P: string }>;
      const field = filters.find((item) => item.TB.startsWith('su_oss_chamado.') && item.TB !== 'su_oss_chamado.id_assunto')?.TB.split('.').at(-1) ?? '';
      calls.push({ field, filters });
      return field === 'data_abertura' || field === 'status' ? [{
        id: '38694', id_cliente: '2070', id_assunto: '11', status: 'A',
        data_abertura: '30/11/2026 10:00:00', mensagem: 'Sem conexão',
      }] : [];
    },
  };
  const reader = new SupportAnalysisReader(connections as never, {} as never, { update: async () => undefined } as never);
  const result = await reader.listRelevantOrders('analysis-1', connection(), {
    id: '11', name: 'OUTROS ASSUNTOS', source_type: null, source_fields: { id: '11', assunto: 'OUTROS ASSUNTOS' },
  }, '2026-11-01', '2026-12-01');

  assert.equal(calls.length, 16);
  assert.equal(result.queried_rows, 2);
  assert.equal(result.deduplicated_rows, 1);
  assert.equal(result.orders.length, 1);
  assert.deepEqual(result.orders[0].collected_by, ['data_abertura', 'status_A']);
  assert.equal(result.orders[0].source_fields?.mensagem, 'Sem conexão');
});

test('evidência preserva IDs, campos IXC, status A e credenciais removidas', () => {
  const source = {
    connection: connection(),
    subjects: [{ id: '11', name: 'OUTROS ASSUNTOS', source_type: 'C', source_fields: { id: '11', assunto: 'OUTROS ASSUNTOS' } }],
  };
  const built = buildEvidence(2026, 11, 60, [source], [{
    connection_id: 'ixc-connection', connection_name: 'IXC Newnet', subject_name: 'OUTROS ASSUNTOS', order: order('38694'),
  }], { queried_rows: 2, deduplicated_rows: 1 });
  const collected = built.evidence.orders[0];

  assert.equal(built.evidence.schema_version, '3.0');
  assert.equal(collected.id, '38694');
  assert.equal(collected.id_cliente, '2070');
  assert.equal(collected.id_contrato_kit, '71');
  assert.equal(collected.id_login, '82');
  assert.equal(collected.activity_in_month.opened, true);
  assert.equal(collected.source_fields['senha'], undefined);
  assert.equal(collected.field_availability['id_cliente'], 'present');
  assert.equal(collected.field_availability['id_diagnostico_especifico'], 'not_returned');
});

test('evidência antiga não pode ser retomada como schema atual e checkpoint incompatível é rejeitado', () => {
  assert.equal(reusableSupportEvidence({ schema_version: '2.3' }), null);
  assert.equal(reusableSupportCheckpoint({ schema_version: 'newnet-ixc-support-checkpoint/1', raw_orders: [] }), null);
  const checkpoint = {
    schema_version: 'newnet-ixc-support-checkpoint/1', scope_signature: '[]',
    subject_keys: [], processed_subject_keys: [], raw_orders: [], queried_rows: 0, deduplicated_rows: 0,
  };
  assert.deepEqual(reusableSupportCheckpoint(checkpoint), checkpoint);
});
