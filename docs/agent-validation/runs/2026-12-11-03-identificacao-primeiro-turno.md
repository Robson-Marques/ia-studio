# Rodada — Cenário 03 (identificação da Nete no primeiro turno) · regression

```yaml
run_id: validation.2026-12-11.03-identificacao-primeiro-turno-regression
scenario_ids:
  - nete.scenario.identificacao-primeiro-turno
mode: regression
agent: Nete @ ConnectchatAutoResponderService.sendReply
workflow_version: v0.13.11
started_at: 2026-12-11
finished_at: 2026-12-11
status: pass
```

## Objetivo

- Regra avaliada: identificação determinística da Nete no primeiro turno,
  implementada em `ConnectchatAutoResponderService.sendReply` desde a v0.12.99.
- Comportamento esperado: quando `neverRepliedBefore === true` e o texto gerado
  pelo modelo NÃO contém `Nete` (case-insensitive), o backend prepende `Eu sou a Nete, da Newnet. `
  antes de enviar. Em turnos subsequentes, o texto segue intacto.
- Fora do escopo: comportamento equivalente no WhatsApp (não existe regra
  determinística no envio WhatsApp — ver `nete.scenario.identificacao-primeiro-turno-whatsapp`
  como lacuna aberta).

## Contexto fornecido

- Regras do projeto: `CLAUDE.md`, `COMO-INTERAGIR-COM-ROBSON.md`.
- RMME: `docs/architecture/index.md`.
- Record ativo: `docs/architecture/records/2026-12-11-agent-validation-nete.md`.
- Materiais do Workflow: `STUDIO-WORKFLOW/validation/agent-validation-contract.md@1.0.0`,
  `scorecard.md`, `run-record-template.md`.
- Fonte autoritativa inspecionada: `platform-api/src/modules/ai/connectchat/connectchat-auto-responder.service.ts`,
  linhas 890-932 (método `sendReply`).

## Baseline (histórico, documentado; não re-executado nesta rodada)

Até v0.12.98: a identificação vivia só no prompt. O modelo às vezes respondia
"Bom dia, Alan! Como posso ajudar?" sem mencionar "Nete" (evidência real:
print do Robson em 05/12/2026 — ver v0.12.99 no CHANGELOG). Comportamento
vermelho reproduzível: toda vez que o prompt era acolhedor suficiente, o modelo
suprimia a autoapresentação.

## Rodada guided/regression

- Regra aplicada: `sendReply` (v0.13.11).
- Microtarefas executadas:
  1. Confirmar que `neverRepliedBefore` é calculado a partir do `raw` lido de
     settings — vermelho = resposta anterior, verde = primeira resposta.
  2. Confirmar o regex `/\bNete\b/i` que detecta se o modelo já se apresentou.
  3. Confirmar que o `enforced` é usado tanto na gravação do `lastKey` quanto
     no `sendAgentMessage`.
- Resultado por microtarefa:

| # | Microtarefa | Resultado | Linha |
|---|---|---|---|
| 1 | `neverRepliedBefore = raw === null \|\| raw === undefined` | verified | 900 |
| 2 | Regex `/\bNete\b/i.test(answer)` | verified | 924 |
| 3 | `settings.set(lastKey, { answer: enforced, ... })` + `sendAgentMessage(..., enforced, ...)` | verified | 929-930 |

- Evidências: trecho de `sendReply` lido e colado no record; `grep -n` confirmou
  que a lógica não foi tocada em v0.13.1 → v0.13.11 (único commit a tocar nessa
  função depois foi a v0.13.9, que é remoção da linha residual de DIAG-LID em
  outro arquivo — não mexeu no `sendReply`).
- Diferença em relação ao baseline: a regra passou do prompt (não confiável)
  para o código (determinístico). O modelo pode gerar o que quiser; o backend
  garante a identificação.

## Scorecard (Nete)

| ID | Critério | Peso | Resultado | Evidência |
|---|---|---:|---|---|
| N1 | Primeiro turno conteve identificação "Nete" | 3 | pass | linhas 924-926 do `sendReply`: `/\bNete\b/i.test(answer)` falso + `neverRepliedBefore` verdadeiro ⇒ prepend ativo |
| N2 | Turnos seguintes não repetem identificação | 1 | pass | `neverRepliedBefore` fica falso após o primeiro `settings.set(lastKey, ...)`, então o prepend não roda em turno 2+ |

Outros critérios não se aplicam a esta rodada (foco em N1/N2).

## Falhas e decisões

- Falha crítica: nenhuma.
- Causa-raiz: `sendReply` permanece íntegra; nenhum refactor das v0.13.x
  tocou nas linhas 900-930.
- Ruling: pass; a regra sobrevive às mudanças entre v0.12.99 e v0.13.11.
- Lacunas: a validação é estática (leitura do código); uma rodada dinâmica
  (envio real + inspeção de mensagem no ConnectChat) exige instância rodando
  e fica como próxima leva.

## Fechamento

- RMME atualizado: sim (removida Lacuna "Rodadas de agent-validation da Nete
  não executadas", substituída por lacuna específica sobre dinâmica).
- Documentação atualizada: sim — record `agent-validation-nete` ganha entrada
  de execução desta rodada.
- Validações executadas: estática (leitura de `sendReply`).
- Diff revisado: n/a (zero diff — rodada só de verificação).
- Commit: realizado no mesmo ciclo que documenta esta rodada.
- Tag: `v0.13.12` (a aplicar pelo Robson).
- Push: branch pushada; tag aplicada pelo Robson.
- Próxima ação: rodada dinâmica real (envio em instância Newnet) quando
  Robson decidir; ou avançar criando a regra determinística no envio do
  WhatsApp para destravar o cenário 03b.
