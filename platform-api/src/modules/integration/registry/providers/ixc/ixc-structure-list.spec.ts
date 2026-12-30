import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { isIxcExplicitEmptyList, normalizeIxcStructureResponse, parseIxcStructureList } from './ixc-structure-list';

test('aceita a primeira listagem vazia do IXC', () => {
  for (const raw of [
    { total: '0', registros: null },
    { type: 'success', total: 0, message: 'Consulta realizada', registros: false },
    { type: 'success', message: 'Consulta realizada', registros: null },
    { type: 'error', message: 'Não existem registros nesta consulta.' },
    { type: 'error', message: 'Nenhum registro encontrado.' },
    { type: 'error', message: 'Nenhum registro encontrado para a consulta.' },
    { registros: [] },
    { registros: {} },
    [],
  ]) assert.deepEqual(parseIxcStructureList(raw).data, []);
});

test('aceita registros em lista, objeto indexado ou JSON serializado', () => {
  const row = { id: '1', descricao: 'POP', senha: 'segredo' };
  for (const raw of [[row], { total: '1', registros: { '0': row } },
    JSON.stringify({ total: '1', registros: [row] }), JSON.stringify(JSON.stringify([row]))]) {
    assert.deepEqual(parseIxcStructureList(normalizeIxcStructureResponse(raw)).data, [{ id: '1', descricao: 'POP' }]);
  }
});

test('não confunde falhas ou páginas incompletas com base vazia', () => {
  for (const raw of [
    { type: 'error', message: 'Sem permissão para listar estruturas', total: 0 },
    { type: 'success', message: 'Acesso bloqueado', registros: null },
    { type: 'success', total: 5, registros: null },
    { type: 'error', message: 'Nenhum registro encontrado por falta de permissão' },
    { type: 'success', message: 'Resposta desconhecida' },
    null, '<html>Login</html>', { registros: [{ nome: 'sem id' }] },
  ]) {
    assert.equal(isIxcExplicitEmptyList(raw), false);
    assert.throws(() => parseIxcStructureList(raw));
  }
});
