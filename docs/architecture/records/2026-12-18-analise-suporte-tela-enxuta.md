---
record_id: record.analise-suporte-tela-enxuta
type: change-record
status: superseded
created_at: 2026-12-18
updated_at: 2026-12-18
superseded_by: docs/architecture/records/2026-12-18-coleta-json-suporte-ixc-v3.md
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
---

# Tela enxuta para análise mensal de suporte

> Registro histórico supersedido: o fluxo atual coleta evidências IXC e exporta
> somente JSON v3, sem relatório Markdown nem conexão de IA.

## Objetivo

Manter a tela de análise de suporte como superfície para iniciar, acompanhar e
selecionar execuções salvas. Resumo, métricas, categorias, padrões e evidências
completas devem ser consultados nos arquivos exportados, sem duplicar o relatório
inteiro na página.

## Decisões

- O painel remove a renderização de `SupportAnalysisDetails` e mantém o progresso,
  falhas e ações de continuidade/reanálise necessárias à operação.
- O novo histórico compacto lista execuções de todos os meses, permite selecionar
  uma execução e baixar seu Markdown ou JSON individualmente.
- O assunto aparece pelo nome amigável, sem número ou nome do provider IXC; a
  conexão de IA aparece somente pelo nome cadastrado, sem a chave técnica do
  provider. IDs completos continuam nos arquivos exportados para reconciliação.
- `SupportAnalysisDetails.jsx` foi removido após a retirada do único consumidor.
  `SupportAnalysisHistory.jsx` é a projeção da lista; a responsabilidade por
  formatar o conteúdo completo permanece em `support-analysis.export.js`.

## Verificação

- Build de produção do painel (`vite build`) passou.
- `git diff --check` passou.
- Não foi feita consulta IXC nem chamada de IA: esta mudança altera a superfície
  de apresentação e a seleção/download de relatórios salvos.
