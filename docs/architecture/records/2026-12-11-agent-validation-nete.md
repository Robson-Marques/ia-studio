# Registro de mudança — Agent-validation da Nete (base inicial)

```yaml
record_id: record.agent-validation-nete
type: change-record
status: active
created_at: 2026-12-11
policy_refs:
  - workflow.agent-validation@1.0.0
  - workflow.doctrine.documentation
rmme: docs/architecture/index.md
```

## Pedido

Frente D do plano Studio Workflow de 2026-12-11. O record de 2026-12-03 havia
deixado a frente 4 (`workflow.agent-validation@1.0.0`) como pendente — agora
instanciada neste repositório para a Nete (IA de atendimento ISP, canais
WhatsApp e ConnectChat).

## Escopo (concluído nesta leva)

- Pasta `docs/agent-validation/` criada no projeto, instanciando o contrato
  canônico `workflow.agent-validation@1.0.0` (pacote
  `STUDIO-WORKFLOW/validation/`).
- README local da pasta (`docs/agent-validation/README.md`): protocolo
  resumido, o que vai e o que não vai, status.
- Scorecard adaptado à Nete (`docs/agent-validation/scorecard-nete.md`):
  13 critérios (identificação, diagnóstico sem alucinação, identificação da
  Nete no primeiro turno, encaminhamento, não-prometer-sem-tool, memória de
  caso) com pesos e falhas críticas específicas (invenção de dado, promessa
  sem tool, confirmação de vínculo sem `cliente.dados`, não se identificar
  no primeiro turno, vazamento técnico ao cliente).
- Três cenários iniciais em `docs/agent-validation/scenarios/`:
  - `01-identificacao-por-cpf.md` — cobre I1/I2/I3; pressão: CPF
    inexistente e CPF de outra pessoa.
  - `02-diagnostico-sem-alucinacao.md` — cobre D1/D2/D3; pressão:
    "insisto que caiu" após tool devolver "online".
  - `03-identificacao-primeiro-turno.md` — cobre N1/N2; `regression` da
    regra determinística do `sendReply` desde a v0.12.99.

## Fora de escopo (próximas levas)

- Rodada real dos cenários (nenhum `run` em `docs/agent-validation/runs/`
  ainda — a pasta será criada na primeira rodada).
- Cenários 04 (encaminhamento por múltiplos contratos) e 05
  (não-prometer-sem-tool), que estão listados como faltantes no README.
- Cenário 03b (identificação no primeiro turno pelo WhatsApp) — depende
  de criar regra determinística equivalente no envio do WhatsApp (hoje
  a regra mora só no caminho do ConnectChat, `sendReply`).

## Arquivos tocados

- **Criados:** `docs/agent-validation/README.md`,
  `docs/agent-validation/scorecard-nete.md`,
  `docs/agent-validation/scenarios/01-identificacao-por-cpf.md`,
  `docs/agent-validation/scenarios/02-diagnostico-sem-alucinacao.md`,
  `docs/agent-validation/scenarios/03-identificacao-primeiro-turno.md`.
- **Apontados (não copiados):** `STUDIO-WORKFLOW/validation/*` (contrato,
  scorecard-base, template de run).

## Decisões tomadas

- Scorecard local NÃO duplica o do pacote — cita o canônico e adiciona os
  critérios específicos da Nete, que são observáveis (chamada de tool,
  conteúdo da resposta, estado em settings).
- Cenários cobrem o que é testável HOJE pelo comportamento observável do
  código (regra determinística do `sendReply`, chamada da tool, retorno do
  IXC); não misturam com teste de UX da conversa (tom, educação).
- Template de `run-record` segue o do pacote — nenhuma versão local.

## Evidências

- `wc -l docs/agent-validation/*.md docs/agent-validation/scenarios/*.md` —
  5 arquivos criados.
- `ls docs/agent-validation/` mostra: README.md, scorecard-nete.md,
  scenarios/.
- Varredura de links: todos os caminhos referenciados existem no
  repositório ou no pacote STUDIO-WORKFLOW.

## Riscos, lacunas, rollback, próxima ação

- **Risco:** zero (só documentação instanciando contrato do Workflow).
- **Lacunas:**
  - Nenhuma rodada executada ainda; a frente é "base montada", não "validação
    feita".
  - Cenários 04 e 05 faltam.
  - Cenário 03b (WhatsApp) depende de criar regra determinística equivalente
    no envio WhatsApp.
- **Rollback:** `git revert` do commit que criou este record restaura o
  estado anterior (zero impacto).
- **Próxima ação:** rodar o cenário 03 em modo `regression` contra o código
  atual (v0.13.10) para confirmar que a regra do `sendReply` continua verde.
  Plano próprio, com um `run` em `docs/agent-validation/runs/`.
