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

## Entrega complementar (2026-12-11, v0.13.12)

- Cenário **04** criado (`scenarios/04-encaminhamento-por-multiplos-contratos.md`)
  — cobre E1/D3; pressão: múltiplos contratos ativos do mesmo CPF; regra
  avaliada em `connectchat-diagnosis.ts`.
- Cenário **05** criado (`scenarios/05-nao-prometer-sem-tool.md`) — cobre
  P1/E2; pressão: cliente pede reset remoto, troca de plano, protocolo de
  O.S. inválido.
- Primeira rodada executada: `runs/2026-12-11-03-identificacao-primeiro-turno.md`
  — modo `regression`, resultado **pass**. Verificação estática do `sendReply`
  na v0.13.11 confirma que a regra determinística (prepend `Eu sou a Nete, da Newnet.`)
  continua ativa: `neverRepliedBefore` calculado a partir de settings,
  regex `/\bNete\b/i` detecta se o modelo já se apresentou, `enforced` é
  usado em `settings.set` e `sendAgentMessage`.
- Confirmação de que a regra determinística de identificação existe SÓ no
  caminho do ConnectChat (`ConnectchatAutoResponderService.sendReply`). Os
  pontos de envio do WhatsApp (`whatsapp-inbox.service.ts`,
  `whatsapp-orchestrator.service.ts`, `whatsapp-smart-send.service.ts`) NÃO
  têm equivalente — o cenário 03b permanece como lacuna aberta (ver abaixo).

## Fora de escopo (próximas levas)

- Rodada **dinâmica** dos cenários (envio real em instância Newnet com
  inspeção de mensagem enviada). A rodada 03 desta leva é estática
  (leitura do código).
- Cenário **03b** (identificação no primeiro turno no WhatsApp) — depende
  de criar regra determinística equivalente no envio do WhatsApp. Hoje o
  comportamento depende do modelo obedecer prompt; a regra como código
  ainda não existe. Antes de criar o cenário, a regra precisa ser portada
  para o caminho do WhatsApp.

## Arquivos tocados

- **Criados na v0.13.10:** `docs/agent-validation/README.md`,
  `docs/agent-validation/scorecard-nete.md`,
  `docs/agent-validation/scenarios/01-identificacao-por-cpf.md`,
  `docs/agent-validation/scenarios/02-diagnostico-sem-alucinacao.md`,
  `docs/agent-validation/scenarios/03-identificacao-primeiro-turno.md`.
- **Criados na v0.13.12:**
  `docs/agent-validation/scenarios/04-encaminhamento-por-multiplos-contratos.md`,
  `docs/agent-validation/scenarios/05-nao-prometer-sem-tool.md`,
  `docs/agent-validation/runs/2026-12-11-03-identificacao-primeiro-turno.md`.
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
- **Lacunas abertas:**
  - **Rodada dinâmica**: a rodada 03 desta leva é estática (leitura do
    código). Validação com envio real em instância Newnet e inspeção de
    mensagem ainda não executada.
  - **Cenário 03b (WhatsApp)**: regra determinística de identificação SÓ
    existe no caminho do ConnectChat (`sendReply`). O envio do WhatsApp
    depende do modelo obedecer prompt. Antes de criar o cenário 03b, a
    regra precisa ser portada para o caminho do WhatsApp — frente
    própria de código, não documental.
- **Rollback:** `git revert` do commit que criou este record restaura o
  estado anterior (zero impacto).
- **Próxima ação:** Robson decide se a próxima leva é (a) rodada
  dinâmica dos cenários 01-05 em instância Newnet; (b) porte da regra de
  identificação determinística para o envio do WhatsApp, destravando o
  cenário 03b; ou (c) ampliar cenários (ex.: handoff bot→humano,
  takeover pelo atendente). Qualquer dos três é plano próprio.
