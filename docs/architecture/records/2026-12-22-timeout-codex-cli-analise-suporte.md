---
record_id: record.timeout-codex-cli-analise-suporte
type: change-record
status: completed
created_at: 2026-12-22
updated_at: 2026-12-22
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
module: docs/architecture/modules/integration.md
capability: docs/capabilities/ixc-monthly-support-report.md
---

# Timeout efetivo do Codex CLI na análise de suporte

## Evidência

A execução chegou à etapa de IA e ficou sem atualização no lote 44/73, após 43
de 86 chamadas concluídas. A conexão selecionada usa Codex CLI. A ponte executava
`runuser`, mas o timeout enviava `SIGKILL` somente ao processo pai e aguardava o
evento `close`. Se o Codex filho mantivesse stdout/stderr abertos, a promessa
continuava pendente: o `catch` da análise não recebia o timeout, o estado do
relatório não mudava e o checkpoint já salvo ficava sem retomada automática.

## Decisão

- Iniciar `runuser` em grupo isolado no Unix e encerrar o grupo inteiro no
  timeout e no limite de saída, incluindo o processo Codex descendente.
- Fazer a chamada rejeitar imediatamente quando o limite vence, sem depender
  do evento `close` dos pipes. O fluxo existente da análise registra a falha
  com mensagem segura e conserva o checkpoint.
- Rastrear execuções ativas e encerrar seus grupos no desligamento normal do
  worker. A retomada reaproveita os lotes já confirmados e repete somente o
  lote cujo resultado não foi persistido.
- Não alterar a coleta IXC nem o JSON v5.

## Limites

O timeout configurado é 180 segundos. Um registro “Sem atualização” depois de
dez minutos ainda pode indicar encerramento abrupto do worker; sem logs de PM2
e do provedor não é possível atribuir esse tipo de interrupção a um evento
remoto específico. A correção garante que o timeout local não fique esperando
indefinidamente por pipes herdados.

## Fontes autoritativas

- `platform-api/src/modules/integration/registry/providers/codex-cli.service.ts`:
  processo, timeout, limite de saída e encerramento.
- `platform-api/src/modules/isp/support-analysis/support-analysis.ai.ts` e
  `support-analysis.service.ts`: progresso e checkpoint preservado por chamada.
- `docs/capabilities/ixc-monthly-support-report.md`: consequência operacional.

## Verificação e entrega

- Build de produção da API NestJS e do painel Vite: aprovado.
- `git diff --check`: aprovado.
- Chamada real ao Codex/IXC não executada nesta máquina.
- Versão de entrega: v0.13.68.
