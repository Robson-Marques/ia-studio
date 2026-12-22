---
record_id: record.progresso-e-lotes-ia-suporte
type: change-record
status: completed
created_at: 2026-12-22
updated_at: 2026-12-22
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
module: docs/architecture/modules/isp.md
capability: docs/capabilities/ixc-monthly-support-report.md
---

# Progresso e lotes da análise de IA do suporte

## Evidência

A execução ficou sem atualização na etapa de IA, com a interface exibindo
`Leitura com IA: lote 1/235` e depois o estado “Sem atualização”. No código,
esse texto era gravado somente depois da resposta do lote; durante a chamada
seguinte a tela continuava mostrando o último lote concluído. A análise fazia
uma chamada sequencial para cada bloco de 20 mil caracteres e depois chamadas
adicionais de consolidação.

## Decisão

- Aumentar os blocos para até 60 mil caracteres e consolidar até oito resumos
  por chamada. As chamadas continuam sequenciais para não aumentar a pressão
  simultânea sobre a conexão de IA.
- Persistir o lote/grupo e o checkpoint antes de aguardar a resposta do
  provedor; atualizar de novo após o resultado. O detalhe mostra qual chamada
  está em voo e quantas já terminaram.
- Versionar o checkpoint com os limites usados. Um checkpoint antigo é
  descartado para a síntese, sem descartar a evidência IXC; uma retomada pode
  reconstruir apenas o relatório Markdown com os agrupamentos atuais.
- Manter o contrato JSON de evidências e as configurações de modelo/esforço.

## Limites e diagnóstico remoto

Uma execução com 235 blocos passa a exigir aproximadamente 79 leituras de lote
e 13 chamadas de consolidação, conforme os tamanhos dos registros. A quantidade
real depende do conteúdo e dos limites de cada O.S. A API tem timeout de 60 s
para os providers HTTP e o Codex CLI tem timeout máximo de 180 s. O estado
“Sem atualização” por mais de dez minutos indica que o job não persistiu
progresso; sem os logs do worker e do provedor da instalação não é possível
atribuir a queda a uma causa remota específica.

## Fontes autoritativas

- `platform-api/src/modules/isp/support-analysis/support-analysis.ai.ts`:
  agrupamento, progresso antes/depois de cada chamada e consolidação.
- `platform-api/src/modules/isp/support-analysis/support-analysis.types.ts` e
  `support-analysis.service.ts`: formato e validação do checkpoint v2.
- `docs/capabilities/ixc-monthly-support-report.md`: comportamento e limites
  da análise mensal.

## Verificação e entrega

- Build de produção da API NestJS e do painel Vite: aprovado.
- `git diff --check`: aprovado.
- Testes automatizados e consulta real ao IXC/IA não executados.
- Release prevista: v0.13.67.
