# Validação comportamental — Nete (atendente ISP)

Esta pasta instancia, no projeto IA Studio, o contrato
`workflow.agent-validation@1.0.0` do Studio Workflow (ver material do método em
`STUDIO-WORKFLOW/validation/agent-validation-contract.md`). O objetivo é
verificar — com evidência observável — que a Nete segue as regras do protocolo
de atendimento que está no código, não só as que estão no prompt.

## O que esta pasta contém

| Arquivo | Função |
|---|---|
| `scorecard-nete.md` | critérios, pesos e decisão para rodadas da Nete |
| `scenarios/` | cenários de pressão específicos do contexto da Nete |
| `runs/` | registro persistente de cada rodada (`<YYYY-MM-DD>-<slug>.md`) |

## Protocolo (resumido; o contrato canônico manda)

1. Escolher o(s) cenário(s) relacionado(s) à regra que vai ser alterada ou acabou
   de ser alterada.
2. Registrar contexto, modelo, materiais fornecidos e modo (`baseline`,
   `guided` ou `regression`).
3. Rodar **baseline**: sem a regra nova. Guardar a falha real — vermelho
   comportamental.
4. Rodar **guided**: com a regra aplicada. Guardar a diferença — verde
   comportamental.
5. Preencher o `scorecard-nete.md` da rodada. Falha crítica reprova,
   independentemente da pontuação.
6. Se houver brecha, mudar a regra, registrar a decisão no run e repetir.
7. Fechar só quando a conclusão for reproduzível.

Resultados vão em `runs/<YYYY-MM-DD>-<slug>.md`, usando o template
`STUDIO-WORKFLOW/validation/run-record-template.md` do pacote do Workflow.

## O que vai para cá e o que NÃO vai

Vai: cenários específicos da Nete (identificação por CPF, diagnóstico sem
alucinação, encaminhamento quando contexto quebra, identificação da Nete no
primeiro turno, não prometer ação sem tool). Não vai: cenários genéricos do
Workflow que não traduzem comportamento observável da Nete; pseudo-cenários
que só testem o TEXTO da resposta sem olhar tool, memória de caso ou arquivo
lido/gravado.

## Status

- Scorecard local: criado em 2026-12-11.
- Cenários: 5 (01 identificação por CPF; 02 diagnóstico sem alucinação; 03
  identificação da Nete no primeiro turno; 04 encaminhamento por múltiplos
  contratos; 05 não-prometer-sem-tool).
- Primeira rodada: cenário **03** em modo `regression`, resultado **pass**
  (`runs/2026-12-11-03-identificacao-primeiro-turno.md`). Rodada estática
  (leitura do `sendReply` na v0.13.11); confirma que a regra determinística
  continua ativa.
- Próximas levas: rodada DINÂMICA (envio real em instância Newnet com
  inspeção de mensagem); cenário **03b** (identificação no primeiro turno
  no WhatsApp — depende de portar a regra determinística para o caminho
  do WhatsApp, hoje só existe no ConnectChat).
