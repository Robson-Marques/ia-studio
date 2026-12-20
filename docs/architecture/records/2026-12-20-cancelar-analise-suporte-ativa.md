---
record_id: record.cancelar-analise-suporte-ativa
type: change-record
status: completed
created_at: 2026-12-20
updated_at: 2026-12-20
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
---

# Cancelar e excluir análise mensal ativa

## Contexto

A tela bloqueia parâmetros enquanto existe análise `QUEUED` ou `RUNNING` para o
mês selecionado. Antes desta alteração, a lixeira só aparecia para estados
terminais, então uma consulta presa não podia ser removida pela tela e mantinha
a janela de reincidência bloqueada.

## Decisão

- Exibir a lixeira em análises na fila/em andamento e usar a confirmação
  existente para avisar que os dados parciais serão apagados.
- Permitir `DELETE /isp/support-analysis/:id` em qualquer estado. A exclusão da
  linha invalida o job pendente; o worker verifica a existência/status nos
  checkpoints e para depois da chamada IXC ou IA atualmente em curso.
- O `catch` do worker não recria nem altera a análise removida.
- Após remover a linha da lista, a tela libera mês, escopo, janela, conexão,
  modelo e esforço para iniciar nova análise.

## Efeitos

- Execuções ativas canceladas perdem os checkpoints e evidências parciais junto
  da linha. A nova execução começa do início com os parâmetros escolhidos.
- Uma requisição externa que já começou não é abortada no meio; pode terminar
  antes de o worker observar o cancelamento. Nenhuma nova página/lote deve
  começar depois que o próximo checkpoint notar a remoção.
- Execuções concluídas/falhas continuam podendo ser apagadas como antes.
- Sem mudança de schema, permissões ou formato de exportação.

## Fontes autoritativas

- `platform-admin/src/pages/ISP/SupportAnalysisHistory.jsx`: lixeira em estados ativos.
- `platform-admin/src/pages/ISP/AnaliseSuporte.jsx`: confirmação e atualização da lista.
- `platform-api/src/modules/isp/support-analysis/support-analysis.controller.ts`: endpoint de exclusão.
- `platform-api/src/modules/isp/support-analysis/support-analysis.service.ts`: exclusão e término cooperativo.
- `platform-api/src/modules/isp/support-analysis/support-analysis.repository.ts`: remoção e leitura de status.

## Verificação e entrega

- Build de produção da API: aprovado.
- Build de produção do painel: aprovado.
- `git diff --check`: aprovado.
- Testes automatizados e consulta real ao IXC não executados.
- Entrega desta revisão: commit, tag anotada e push de `v0.13.62`.
