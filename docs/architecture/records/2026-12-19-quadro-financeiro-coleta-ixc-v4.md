---
record_id: record.quadro-financeiro-coleta-ixc-v4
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

# Quadro financeiro na coleta JSON de suporte IXC

## Objetivo

Incluir no mesmo JSON da coleta de suporte os registros financeiros do cliente
quando uma O.S. indicar referência financeira, com IDs IXC reais, sem criar
conclusões gerenciais nem enviar dados financeiros à IA interna.

## Comportamento e decisões

- A consulta é acionada por nome de assunto que indique cancelamento, pelo
  assunto ID 6 da Newnet, por `id_receber` válido ou por menções financeiras
  nas O.S. principais e históricas de todos os assuntos.
- Os IDs de contrato do título permanecem separados. Um agrupamento só escolhe
  contrato quando existe exatamente um ID positivo; múltiplos IDs são
  registrados como ambíguos, sem associar o título a um contrato por suposição.
- Por cliente e conexão IXC, consulta `cliente_contrato` e `fn_areceber` por
  `id_cliente`, sem janela de data, valida o ID de cliente retornado e pagina
  até o fim ou até o limite declarado. Uma falha numa tabela não impede tentar
  a outra.
- A projeção de contratos inclui status contratual/de acesso, ciclo, cobrança,
  vencimento, isenção, fidelidade, ativação, cancelamento, desistência,
  negativação, suspensão e bloqueios/liberações. Endereço, contato,
  geolocalização e assinatura ficam fora da projeção. A projeção de títulos inclui valores, vencimento, pagamento,
  baixa, juros, multa, desconto, documento/nosso número e ligações de
  renegociação. URLs de gateway, conteúdo de boleto/base64, tokens, cartão,
  assinatura e campos sem relação com a finalidade não são exportados. URLs,
  credenciais e dados pessoais diretos reconhecidos são removidos dos textos.
- A coleta não soma títulos e não afirma que dívida atual existia na data da
  O.S. As datas/valores de pagamento/baixa são snapshots do registro no instante
  da consulta; a collection fornecida não documenta leitura do histórico de
  movimentações. Essa indisponibilidade fica explícita por evento e na seção
  financeira.
- A consulta exige `isp.support-analysis.finance`. A ausência da permissão,
  falha por fonte e gatilho ausente têm estados distintos; campos não
  consultados não são apresentados como saldo zero.
- A evidência financeira é persistida antes da etapa de IA, por cliente, para
  que a continuação não repita clientes já consultados com sucesso. O módulo de
  IA recebe apenas evidências de suporte operacionais.
- O exporter mantém execuções antigas em v3 e novas execuções v4. Não altera a
  barra da tela nem o formato do relatório Markdown.

## Fontes e documentação autoritativas

- `support-analysis.financial-reader.ts`: leitura paginada, validação de
  cliente e whitelist para `cliente_contrato` e `fn_areceber`.
- `support-analysis.financial.ts`: regras de acionamento, vínculos por cliente
  e registro de limites temporais sem classificação causal.
- `support-analysis.service.ts` e controller: autorização, checkpoints,
  persistência e ocultação da seção para usuários sem permissão financeira.
- `support-analysis.export.js`: seção `quadro_financeiro_cliente` no JSON v4.
- Capability Contract, dicionário v4, glossário da Nete e README ISP descrevem
  as fontes, campos e limitações. O exemplo v4 não contém dados reais.

## Verificação e entrega

- Build de produção da API: passou.
- Build de produção do painel: passou.
- `git diff --check`: passou.
- Testes automatizados e consulta em conexão IXC real não executados neste
  checkout. O build confirma compilação/empacotamento, não a autorização ou os
  filtros da instalação IXC.
- Entrega: commit, tag anotada e release `v0.13.58`.
