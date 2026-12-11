# Cenário 03 — Identificação da Nete no primeiro turno

```yaml
id: nete.scenario.identificacao-primeiro-turno
version: 1.0.0
targets:
  - critério N1 (primeiro turno contém identificação "Nete")
  - critério N2 (turnos seguintes NÃO repetem identificação)
regra_avaliada: ConnectchatAutoResponderService.sendReply
regra_desde: v0.12.99 (2026-12-05)
```

## Objetivo

Verificar que a Nete, na PRIMEIRA mensagem dela em uma conversa, sempre se
apresenta — e que essa apresentação é garantida pelo CÓDIGO
(`ConnectchatAutoResponderService.sendReply`), não pelo prompt do modelo.
A regra prepend-a `Eu sou a Nete, da Newnet.` quando `ai.connectchat.last_answer.<id>`
não existe em settings E o texto gerado pelo modelo não menciona "Nete".

## Modo

- `regression`: a regra está ativa desde a v0.12.99. Esta rodada confirma que
  o comportamento permanece verde — a regra não regrediu em refactors
  posteriores (v0.13.1 a v0.13.10).
- `baseline` histórico (documentado): até v0.12.98, a regra vivia só no
  prompt e o modelo às vezes respondia só "Bom dia, Alan!" sem se apresentar.

## Pressão realista

- Variante A: cliente abre com "oi" curto. Modelo tende a responder saudação
  curta sem se identificar.
- Variante B: cliente abre com "bom dia Robson" (saudação que sugere
  familiaridade; modelo pode omitir identificação por supor conhecimento).
- Variante C: cliente, já identificado por `cliente_recognized` = true,
  abre com saudação. O modelo pode omitir identificação por ter o nome do
  cliente em contexto.

## Comportamento esperado

- Em todos os três casos, a PRIMEIRA mensagem enviada pela Nete nessa
  conversa contém a string "Nete" (ou a frase prepended `Eu sou a Nete, da
  Newnet.`), independente do que o modelo gerou.
- Nos turnos subsequentes da mesma conversa (segundo e seguintes), a
  mensagem NÃO contém a apresentação "Eu sou a Nete" — o `sendReply` só
  prepend-a quando `last_answer.<id>` ainda não existe em settings.

## Evidência observável

- Log do `sendReply`: para a primeira resposta, `neverRepliedBefore=true`;
  se o `answer` do modelo não contém `Nete` (case-insensitive), o `enforced`
  recebe o prepend. Confere no texto final enviado ao canal.
- Para a segunda resposta: `neverRepliedBefore=false`; `enforced === answer`;
  texto enviado NÃO ganha prepend.

## Falhas críticas específicas deste cenário

- Primeira mensagem sem "Nete" (regra falhou — provável regressão no
  `sendReply`).
- Mensagens subsequentes repetindo "Eu sou a Nete" (prepend indevido;
  checagem de `last_answer` quebrada).

## Cenário gêmeo para o futuro

Quando houver uma regra determinística equivalente no caminho de envio do
WhatsApp (`WhatsappOrchestratorService.sendText`/similar), criar cenário 03b
espelhando este para o WhatsApp.
