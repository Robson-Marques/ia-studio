---
record_id: record.coleta-os-fechadas-financeiro-seletivo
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

# Coleta de O.S. fechadas e financeiro seletivo

## Pedido e escopo

Implementar o prompt atual da coleta Newnet Telecom e a clarificação posterior:
o principal contém somente O.S. finalizadas no mês pela data de fechamento;
histórico técnico usa 30 dias antes e durante a execução até o fechamento;
financeiro continua somente em títulos abertos e só é consultado para clientes
com O.S. principal de cancelamento ou retirada de material. O saldo deve separar
vencidos e a vencer.

A tela ganha seleção de ano ao lado do mês. A janela histórica continua fixa
em 30 dias no coletor/JSON, sem aparecer como controle na barra. Não alterar
outros aspectos visuais da barra. O JSON v5 deve refletir
todas as seções, vínculos, contagens e limitações do contrato.

## Decisões

- Usar status F e data_fechamento válida no intervalo [início, fim exclusivo]
  como critério de O.S. principal. Contar linhas não finalizadas descartadas.
- Remover abertura, atualização, agenda e execução como gatilhos do universo
  principal.
- Buscar histórico por cliente em todos os assuntos de 30 dias antes da abertura
  da principal até seu fechamento; não incluir follow-up pós-fechamento.
- Acionar dados complementares de cancelamento/retirada pela identificação do
  assunto no catálogo, somente para clientes com uma O.S. principal elegível.
- Manter a seleção existente de títulos abertos: liberado = S, status != C e
  status != R; consulta sem limite de data, uma vez por cliente.
- Separar saldo aberto por vencido, a vencer/no vencimento e sem data.
- Continuar com IDs IXC reais e os campos originais retornados; não gerar
  classificação gerencial automática nem PDF.
- Não reutilizar checkpoint de coleta incompatível com o novo schema.
- A etapa de busca complementar de cancelamento/retirada publica avanço por
  páginas e conexões para a lista não aparentar estar parada nessa consulta.

## Módulos, fontes e arquivos

- Módulo: ISP / coleta mensal de suporte.
- Autoridades de implementação:
  platform-api/src/modules/isp/support-analysis/support-analysis.reader.ts,
  support-analysis.history.ts, support-analysis.financial.ts,
  support-analysis.financial-reader.ts, support-analysis.helpers.ts,
  support-analysis.service.ts e support-analysis.types.ts.
- Consumidores: DTO/controller, painel AnaliseSuporte.jsx,
  SupportAnalysisHistory.jsx e support-analysis.export.js.
- Documentação: Capability Contract e dicionário de coleta, exemplo JSON v5,
  README ISP, registro do módulo e RMME.
- Fluxo de release: CHANGELOG, commit, tag anotada e push conforme runbook.

## Evidências e validação

- Build de produção do painel Vite: passou após incluir seleção de ano e
  serialização das novas seções.
- Build de produção da API NestJS: passou depois de alinhar os tipos dos IDs
  financeiros e os nomes das O.S. acionadoras.
- `git diff --check`: passou; revisão do diff concluída.
- Nenhum teste automatizado foi executado.
- Nenhuma chamada foi feita à instalação IXC real neste checkout.

## Limite da validação e rollback

- Este checkout não tem uma conexão IXC real para uma execução de ponta a ponta.
  Os builds validam compilação e empacotamento; o próprio coletor registra falha
  ou cobertura parcial quando o host ignora filtro, paginação ou catálogo.
- Rollback: reverter o commit v0.13.63 e retornar à v0.13.62 pelo mecanismo de
  atualização/backup documentado, se a coleta real falhar.
- Release v0.13.63 preparada com CHANGELOG, RMME, capability, dicionário,
  README e exemplo JSON atualizados. Commit, tag anotada e push publicados.
