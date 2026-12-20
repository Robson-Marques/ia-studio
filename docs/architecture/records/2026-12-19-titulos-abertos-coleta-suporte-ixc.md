---
record_id: record.titulos-abertos-coleta-suporte-ixc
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

# Coletar somente títulos financeiros em aberto

## Objetivo

Evitar paginar e exportar títulos recebidos, baixados ou cancelados quando a
análise mensal de suporte precisa consultar pendências atuais por cliente.

## Comportamento e decisões

- `fn_areceber` aplica no IXC a regra de aberto que o provider já usa para
  `financeiro.boleto_aberto`: `liberado = S`, `status != C` e `status != R`.
  Não usar somente `status = A`, pois o IXC pode manter títulos abertos em outros
  estados (por exemplo, renegociados ou em cobrança).
- A consulta continua sem janela de data: retorna títulos em aberto na coleta,
  vencidos ou a vencer. Títulos fechados, cancelados e recebidos/baixados não
  são paginados nem incluídos. A consulta de `cliente_contrato` permanece igual.
- A seção financeira do JSON v4 passa a `newnet-ixc-support-financial/1.1` e,
  quando a consulta é executada, registra `selecao_de_titulos` com os filtros
  efetivamente usados. Sem gatilho financeiro ou permissão, esse campo é nulo.
- `id_receber` só liga para título presente na seleção de abertos. Ausência
  nessa lista não declara o ID inexistente; ele pode se referir a título fechado,
  recebido, cancelado ou fora da fonte disponível.
- Ao continuar uma análise cuja seção financeira não registra o escopo de
  títulos em aberto, o sistema descarta essa seção antiga e consulta novamente
  todos os clientes acionados. A evidência de O.S. e histórico é reutilizada.
  JSONs de análises já concluídas continuam representando a coleta original e
  precisam ser regenerados para usar o novo filtro.

## Fontes autoritativas

- `platform-api/src/modules/integration/registry/providers/ixc/ixc-billing.operations.ts`: definição canônica de boleto em aberto.
- `platform-api/src/modules/isp/support-analysis/support-analysis.financial.ts`: critérios compartilhados e contrato da seleção.
- `platform-api/src/modules/isp/support-analysis/support-analysis.financial-reader.ts`: filtros na consulta IXC de `fn_areceber`.
- `platform-api/src/modules/isp/support-analysis/support-analysis.service.ts`: descarte seguro de evidência financeira antiga ao continuar.
- `platform-admin/src/pages/ISP/support-analysis.export.js`: exportação dos critérios no JSON.
- Capability Contract, dicionário v4, README ISP e Glossário da Nete: semântica e cobertura.

## Verificação e entrega

- Build de produção da API: aprovado.
- Build de produção do painel: aprovado.
- `git diff --check`: aprovado.
- Testes automatizados e consulta real ao IXC não executados neste checkout.
- Entrega desta revisão: commit, tag anotada e push de `v0.13.61`.
