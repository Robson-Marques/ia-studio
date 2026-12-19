---
record_id: record.selecao-janela-esforco-suporte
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

# Seletores funcionais da análise de suporte

## Objetivo

Reparar a barra da análise de suporte: deixar a janela histórica selecionável e
fazer o seletor de esforço exibir e enviar o valor escolhido. Revisar os
arquivos do fluxo para remover dados sem consumidor e listas duplicadas. Manter
o contrato e a estrutura do JSON v3.

## Decisões e comportamento

- A janela seleciona 30, 60 ou 90 dias. O valor é validado na API, usado tanto
  para buscar o histórico por cliente quanto para vinculá-lo a cada O.S.
  principal, e registrado nos campos existentes `lookback_days` do JSON v3.
- O campo `period.lookback_days`, a seção `customer_history` e os filtros
  descrevem o número efetivamente consultado. A estrutura do JSON v3 não mudou.
- O componente compartilhado `Select` agora percorre fragments e grupos ao
  achatar opções. Isso corrige o parser na origem; o seletor de esforço também
  renderiza opções de forma declarativa. Valor de esforço incompatível com o
  modelo selecionado volta para `low` e é enviado assim.
- O leitor passou a usar uma única lista de campos de data para coleta mensal e
  estrutural. Foram removidos o mapa `rows_by_filter` sem consumidor e o campo
  `orderId` sem leitura.
- A tabela de análises existente continua salvando os dias e as opções da IA;
  não há migração nem mudança de schema.

## Arquivos e dependências

- Painel: `platform-admin/src/pages/ISP/AnaliseSuporte.jsx` apresenta os
  seletores e envia janela/esforço.
- API: `support-analysis.constants.ts`, DTO, controller, service, reader,
  history, helpers, repository e types validam a janela, consultam e registram
  os dados sem alterar o formato do JSON.
- Documentação: Capability Contract, dicionário v3, RMME, módulo ISP, READMEs e
  glossário da Nete descrevem o comportamento atual.
- A exportação continua em `support-analysis.export.js`. O número e os textos
  da janela nos campos já existentes refletem a escolha; schema, nomes dos
  campos e exemplo JSON não foram alterados.

## Verificação e entrega

- Build de produção da API (`nest build`): passou.
- Build de produção do painel (`vite build`): passou.
- `git diff --check`: passou.
- Testes automatizados e chamadas IXC/IA reais não executados nesta entrega.
- Entrega: commit, tag anotada e release `v0.13.53`.
