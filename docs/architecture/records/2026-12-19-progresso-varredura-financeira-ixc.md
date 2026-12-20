---
record_id: record.progresso-varredura-financeira-ixc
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

# Progresso da coleta financeira do IXC

## Objetivo

Corrigir a execução que permanecia visualmente em 3% durante a consulta
financeira e tornar visível o avanço de uma varredura longa. Reduzir a espera
por cliente sem alterar os campos ou o formato do JSON v4.

## Comportamento e decisões

- `FINANCIAL_SCAN` possui faixa própria de percentual, entre a coleta IXC e a
  análise de IA. Antes dessa mudança, a função do painel não reconhecia essa
  etapa e usava o fallback de 3% para qualquer execução em andamento.
- A leitura de `cliente_contrato` e `fn_areceber` é independente e somente de
  leitura; ambas são solicitadas em paralelo para cada cliente.
- O serviço persiste o progresso após cada página. Como o IXC não informa o
  número total de páginas, a fração da consulta é aproximada; o andamento inclui
  cliente, tabela, página e registros únicos.
- Escritas de progresso são serializadas e monotônicas quando as duas tabelas
  respondem em ordens diferentes. O histórico salvo expõe o detalhe no tooltip
  existente do percentual, sem alterar a barra de seletores nem aumentar a
  altura dos cartões.
- A evidência financeira continua persistida ao final de cada cliente para que
  `Continuar análise` reaproveite os clientes completos. Páginas de um cliente
  interrompido podem ser consultadas novamente ao retomar; não há checkpoint
  por página.
- Nenhum campo, seção, conteúdo ou versão do JSON de evidências foi alterado.

## Fontes autoritativas

- `platform-admin/src/pages/ISP/support-analysis.constants.js`: percentuais por etapa.
- `platform-admin/src/pages/ISP/SupportAnalysisHistory.jsx`: progresso e detalhe ao passar o mouse.
- `platform-api/src/modules/isp/support-analysis/support-analysis.financial-reader.ts`: consulta IXC paginada e concorrente.
- `platform-api/src/modules/isp/support-analysis/support-analysis.service.ts`: persistência serializada do avanço e checkpoints por cliente.
- Capability Contract, README ISP e Glossário da Nete: limites e comportamento visível.

## Verificação e entrega

- Build de produção da API: passou.
- Build de produção do painel: passou.
- `git diff --check`: passou.
- Testes automatizados e consulta real ao IXC não executados neste checkout.
- O processo já em execução na instalação não recebe esta correção até a
  aplicação da nova tag; a implantação pode reiniciar o worker.
- Entrega prevista nesta revisão: commit, tag anotada e push de `v0.13.59`.
