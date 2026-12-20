---
record_id: record.remover-seletor-janela-historico-suporte
type: change-record
status: completed
created_at: 2026-12-20
updated_at: 2026-12-20
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
module: docs/architecture/modules/isp.md
capability: docs/capabilities/ixc-monthly-support-report.md
---

# Remover o seletor fixo do histórico de suporte

## Pedido

O campo “Janela do histórico” aparecia como seletor, mas estava desabilitado e
sempre mostrava 30 dias. Remover esse controle que sugeria uma opção que o
usuário não podia escolher.

## Decisão e efeito

- Remover somente o campo da janela histórica da barra. Os controles de ano,
  mês, escopo, assunto, conexão de IA, modelo e esforço permanecem como estavam.
- Parar de enviar `lookback_days` pela interface. A API usa
  `DEFAULT_LOOKBACK_DAYS = 30` e mantém o histórico técnico de 30 dias por O.S.
  principal no JSON.
- Não gerar classificação automática de reincidência. A janela determina o
  período de histórico coletado para consulta posterior.
- Não alterar schema, formato do JSON v5, filtros de O.S. ou regra financeira.

## Fontes autoritativas

- `platform-admin/src/pages/ISP/AnaliseSuporte.jsx`: remove o campo e o parâmetro
  de janela que ele enviava.
- `platform-api/src/modules/isp/support-analysis/support-analysis.constants.ts`:
  mantém o padrão de 30 dias no coletor.
- `docs/capabilities/ixc-monthly-support-report.md`: registra que o período é
  automático e não selecionável na interface.

## Verificação e entrega

- Build de produção do painel Vite: aprovado.
- Build de produção da API NestJS: aprovado.
- `git diff --check`: aprovado.
- Testes automatizados e consulta real ao IXC não executados.
- Release v0.13.64: commit, tag anotada e push conforme o fluxo de versão.
