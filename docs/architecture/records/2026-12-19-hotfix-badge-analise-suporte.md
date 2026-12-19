---
record_id: record.hotfix-badge-analise-suporte
type: change-record
status: completed
created_at: 2026-12-19
updated_at: 2026-12-19
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
---

# Hotfix do erro de renderização da análise de suporte

## Objetivo

Impedir que a página inteira quebre ao abrir uma análise salva com status de
falha.

## Causa e correção

- `AnaliseSuporte.jsx` renderizava `<Badge>` no bloco de status `FAILED`, mas o
  identificador não estava importado de `@/components/ds`. O Vite empacotava a
  referência global e a exceção aparecia somente em runtime ao abrir uma análise
  com falha.
- O import foi corrigido e os componentes JSX usados pelo arquivo foram
  conferidos contra os símbolos locais/importados.
- API, coleta IXC, JSON v3 e comportamento de análises sem falha não foram
  alterados.

## Verificação e entrega

- Build de produção do painel (`vite build`): passou.
- `git diff --check`: passou.
- Smoke test no navegador e chamadas IXC/IA reais: não executados.
- Entrega: commit, tag anotada e release `v0.13.54`.
