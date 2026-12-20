---
record_id: record.precisao-progresso-financeiro-ixc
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

# Precisão visível do progresso financeiro IXC

## Objetivo

Evitar que a varredura financeira pareça congelada quando atualiza menos de um
ponto percentual por página ou cliente.

## Comportamento e decisões

- Durante `FINANCIAL_SCAN`, o percentual continua sendo aproximado porque o IXC
  não informa o total de páginas. A tela agora exibe uma casa decimal, enquanto
  as demais etapas mantêm o percentual inteiro.
- O avanço da barra continua vindo dos valores persistidos no relatório e o
  polling permanece a cada quatro segundos.
- Cliente, tabela, página e quantidade de registros únicos permanecem no
  detalhe acessível ao passar o mouse sobre a barra.
- Nenhum controle da barra de seleção, campo do JSON ou fluxo de coleta foi
  alterado.

## Fontes autoritativas

- `platform-admin/src/pages/ISP/support-analysis.constants.js`: precisão do percentual financeiro.
- `platform-admin/src/pages/ISP/SupportAnalysisHistory.jsx`: formatação do percentual por etapa.
- Capability Contract, README ISP e Glossário da Nete: comportamento e limite da estimativa.

## Verificação e entrega

- Build de produção do painel: passou.
- `git diff --check`: passou.
- Testes automatizados e consulta real ao IXC não executados neste checkout.
- Entrega prevista nesta revisão: commit, tag anotada e push de `v0.13.60`.
