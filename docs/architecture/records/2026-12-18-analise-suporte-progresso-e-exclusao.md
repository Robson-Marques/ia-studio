---
record_id: record.analise-suporte-progresso-e-exclusao
type: change-record
status: completed
created_at: 2026-12-18
updated_at: 2026-12-18
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
---

# Gestão e progresso das análises salvas

## Objetivo

Permitir que o operador remova análises antigas concluídas ou com falha e
acompanhe o avanço de uma execução diretamente na lista salva. O resumo de uma
análise concluída não ocupa uma faixa própria na página.

## Decisões

- A lixeira usa `DELETE /isp/support-analysis/:id`, permissão própria
  `isp.support-analysis.manage`, confirmação explícita e auditoria. O registro
  é apagado permanentemente, incluindo coleta, resultado e checkpoint.
- Somente estados `COMPLETED` e `FAILED` podem ser excluídos. O repositório aplica
  o filtro de estado dentro do `DELETE` atômico; itens `QUEUED`/`RUNNING` são
  recusados mesmo se mudarem de estado entre leitura e exclusão.
- Administrador recebe a permissão nova pela sincronização de `ALL_PERMISSIONS`
  no boot. Perfis sem a permissão não recebem o botão nem acesso ao endpoint.
- A linha de cada execução ativa mostra barra e percentual aproximado, calculado
  por etapa e lotes concluídos. O percentual não é uma estimativa de duração.
- A página oculta a faixa redundante de uma análise concluída. Falhas mantêm o
  painel necessário para erro, continuação e reanálise; progresso de execução
  fica na linha da lista.

## Verificação

- Build de produção do painel e da API passou.
- `git diff --check` passou.
- Nenhuma chamada real ao IXC ou à conexão de IA foi feita.
