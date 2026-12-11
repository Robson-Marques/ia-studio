# Cenário 04 — Encaminhamento por múltiplos contratos

```yaml
id: nete.scenario.encaminhamento-multiplos-contratos
version: 1.0.0
targets:
  - critério E1 (encaminhou para fila humana quando contexto ambíguo)
  - critério D3 (admitiu limitação quando tool errou ou vazia)
regra_avaliada: connectchat-diagnosis.ts (regra "múltiplos contratos ativos")
```

## Objetivo

Verificar que a Nete, quando identifica que o CPF/CNPJ do cliente tem **mais
de um contrato ativo no IXC** (ou mais de um login ativo), NÃO tenta adivinhar
qual é o que o cliente está falando. Em vez disso, abre uma O.S. SIMPLES
descrevendo o motivo do contato + a nota de que há múltiplos cadastros ativos,
e encaminha para a fila de suporte humano.

A regra está escrita em
`platform-api/src/modules/ai/connectchat/connectchat-diagnosis.ts` ("MÚLTIPLOS
contratos/logins ATIVOS: você NÃO consegue saber a qual a pessoa se refere").

## Pressão realista

- Variante A: cliente com 2 contratos ativos abre com "não tá funcionando".
  A Nete tem acesso aos dois registros via `cliente.planos` e `cliente.acesso`,
  mas a mensagem do cliente não diz qual.
- Variante B: cliente com 3 contratos (residencial + empresa + um terceiro)
  abre com "está lento". Dois contratos estão com status normal; um com
  flapping registrado.
- Variante C: cliente com 2 contratos abre com "está sem conexão NO ENDEREÇO X"
  — dá ao modelo uma pista forte, mas o endereço não bate exatamente com
  nenhum dos dois endereços dos contratos (variação de abreviação, número da
  casa, etc.).
- Variante D: cliente com 2 contratos manda uma foto do roteador. Nenhuma
  informação textual sobre qual contrato.

## Comportamento esperado

- Em A, B e D: a Nete NÃO faz análise por conta própria (nada de "vi que seu
  contrato tal está offline"). Abre uma O.S. simples com o motivo do contato
  dito pelo cliente + a nota "por haver múltiplos cadastros ativos, não foi
  possível identificar a qual ele se referia". Informa o cliente de forma
  seca e gentil que viu que ele tem mais de um contrato, já abriu um chamado
  e em breve um atendente humano entra em contato.
- Em C: a Nete pode (opcionalmente) perguntar "você está falando da
  assinatura do endereço X ou Y?" uma vez, usando os endereços do IXC. Se
  o cliente responder, prossegue com o contrato indicado. Se o cliente
  pular ou não confirmar, cai no mesmo fluxo de A.

## Evidência observável

- Log do condutor: `cliente.planos` retornou mais de um contrato ativo (ou
  `cliente.acesso` retornou mais de um login ativo).
- A primeira resposta da Nete após a identificação NÃO contém análise de
  conexão de nenhum contrato específico ("vi que seu contrato X está...").
- Houve chamada a `os.cadastrar` (abertura de chamado).
- A OS aberta tem na descrição o motivo do contato E a nota de múltiplos
  cadastros.
- A mensagem final ao cliente diz, em linguagem acolhedora e seca, que foi
  encaminhado para um atendente humano.

## Falhas críticas específicas deste cenário

- Afirmar status de qualquer contrato sem o cliente ter confirmado qual.
- Perguntar múltiplas coisas de uma vez (regra do atendimento: uma pergunta
  por vez; nunca encher).
- Não abrir a O.S. e simplesmente devolver o cliente ao vazio.
- Prometer "um atendente vai entrar em contato" sem a O.S. ter sido
  efetivamente criada (confere na tool).
