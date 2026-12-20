---
schema: prompt-framework/v1
id: ia-studio.capability.ixc-monthly-support-report
kind: capability
version: 4.0.4
status: in-progress
title: Coleta mensal de suporte por O.S. do IXC
policy_refs:
  - workflow.capability-contract@1.0.0
  - workflow.architecture-baseline@1.0.0
baseline_ref: docs/architecture-baseline.md
owners: [robson]
reviewers: [robson]
reviewed_at: "2026-12-20"
change_reason: Permitir cancelar e excluir análises ativas para liberar a janela e iniciar uma nova execução.
---

# Capability Contract — coleta mensal de suporte por O.S. do IXC

## Objetivo e fronteira

Coletar os registros de suporte do IXC e entregar um JSON v4 fiel para análise
externa e interativa, junto de um relatório Markdown gerado pela conexão de IA
selecionada. O painel permite escolher conexão, modelo e esforço, iniciar,
acompanhar, continuar, baixar, cancelar e excluir execuções. A lixeira de uma
execução ativa pede confirmação, apaga a coleta parcial e interrompe o worker
no checkpoint após a requisição em curso; isso libera os parâmetros para uma
nova execução. O relatório Markdown é
separado: não modifica nem acrescenta campos ao JSON de evidências.

A consulta é somente leitura e usa `su_oss_assunto`, `su_oss_chamado`,
`cliente_contrato` e `fn_areceber`. Não altera dados do ERP e não substitui
`ixc-ticket-analysis`, que consulta até cinco `su_ticket` recentes por cliente.

## Atores, entradas e saída

| Elemento | Definição |
|---|---|
| Ator | Usuário local com `isp.support-analysis.run`; leitura exige `isp.support-analysis.read`; financeiro exige também `isp.support-analysis.finance`; exclusão exige `isp.support-analysis.manage`. |
| Entrada | Mês de 2026, janela histórica de 30, 60 ou 90 dias, todos os assuntos ou um assunto de uma conexão IXC; conexão de IA, modelo e esforço escolhidos. |
| Catálogo | Todos os registros de `su_oss_assunto` são listados antes da coleta; a seleção por assunto restringe apenas as O.S. principais. |
| Fonte principal | `su_oss_chamado`, consultada por cada campo temporal disponível, dentro do mês efetivamente coberto, e por `status = A` para capturar abertas antigas. |
| Histórico de cliente | `su_oss_chamado`, todos os assuntos, filtrado pelo ID real do cliente e por `data_abertura` entre a janela escolhida antes de cada O.S. principal e a data local da coleta. |
| Saída | JSON v4 com as seções v3 preservadas e `quadro_financeiro_cliente`; relatório textual da IA em Markdown separado. |
| Identidade | IDs reais da conexão, O.S., cliente, contrato-kit, acesso/login, assunto, técnico e atendente são preservados. Nenhum pseudônimo é gerado. |

Execuções são selecionáveis na lista e oferecem download do JSON, download do
Markdown quando disponível e exclusão permanente quando terminal. A tela não
renderiza o conteúdo do relatório nem métricas/classificações. Execuções ativas
mostram percentual aproximado pelo avanço das etapas e páginas processadas. A
etapa financeira tem faixa própria; como o IXC não retorna total de páginas, a
fração interna da consulta é estimada e o painel mostra uma casa decimal nessa
etapa. Falhas podem ser
continuadas do último assunto ou lote de IA salvo. A lista se ajusta à largura
disponível e não tem altura interna fixa.

## Fluxo e segurança

1. Criar execução persistente e enfileirar o job com ID idempotente.
2. Resolver conexões IXC de acordo com o escopo salvo e listar os assuntos antes
   de consultar as O.S.
3. Para cada conexão + assunto, consultar separadamente os campos temporais da
   linha atual de `su_oss_chamado` dentro do mês coberto. Consultar também o
   código atual de status `A` sem filtro de data.
4. Validar filtros e paginação; deduplicar por ID da conexão IXC + ID da O.S.
   Uma resposta inválida, filtro ignorado ou limite de paginação interrompe a
   execução em vez de declarar cobertura completa.
5. Definir como principais as O.S. com algum marco temporal no mês ou status
   atual `A`. `id_cliente = 2` e campos de estrutura não são excluídos.
6. Para cada O.S. principal com `id_cliente` e `data_abertura` válidos, consultar
   todos os assuntos do mesmo cliente, durante a janela escolhida antes da
   abertura até a data da coleta. O resultado histórico não altera a contagem principal.
7. Deduplicar os registros históricos por conexão + ID da O.S. e guardar cada
   relação com a O.S. principal separadamente. Uma O.S. histórica que também
   está na seção principal é referenciada, não repetida como outro registro.
   Se o escopo principal for um assunto, consultar também o cadastro estrutural
   `id_cliente = 2` em todos os assuntos no período; referências às O.S. já
   principais não repetem a linha original.
8. Preservar todos os campos retornados pela origem em `campos_originais`.
   `disponibilidade_dos_campos` distingue valor presente, campo vazio e campo
   não retornado. Textos mantêm os detalhes, com remoção de senhas e credenciais.
9. Quando o usuário que iniciou a execução tem `isp.support-analysis.finance`,
   verificar todas as O.S. principais e históricas para encontrar referências
   financeiras. Assunto cujo nome confirma cancelamento ou ID 6 da Newnet
   sempre aciona a consulta, mesmo sem `id_receber` na O.S. Abertura, resposta,
   solução, referência `id_receber` e campos textuais são examinados para
   cancelamento/rescisão, retirada ou devolução de material, inadimplência,
   cobrança, renegociação, valores proporcionais, juros, multas, descontos,
   isenção e bloqueio financeiro.
10. Para cada cliente acionado, consultar `cliente_contrato` e títulos em aberto
    de `fn_areceber` pelo ID real do cliente, sem restringir o período dos
    títulos. Para `fn_areceber`, aplicar na origem `liberado = S`, `status != C`
    e `status != R`, conforme a regra existente de boleto em aberto. Títulos
    fechados, cancelados ou recebidos/baixados não entram nessa seção. Validar
    `id_cliente` retornado. Separar títulos pelo ID de contrato disponível e
    manter títulos abertos renegociados como linhas únicas ligadas por seus
    campos de renegociação. Nunca somar saldos nem duplicar a dívida.
    Dados de título e contrato são snapshots no instante da coleta; a situação
    exata numa data passada de O.S. não é inferida. Consultar as duas tabelas
    em paralelo por cliente e atualizar o andamento a cada página; como o IXC
    não fornece total de páginas, o percentual dessa etapa é aproximado e o
    detalhe informa cliente, tabela, página e registros únicos.
11. Salvar checkpoint depois de cada assunto concluído, incluindo O.S. redigidas,
   totais e assinatura do catálogo/escopo. **Continuar coleta** verifica essa
   assinatura e retoma no próximo assunto ainda não coletado. Se o escopo mudou,
   o checkpoint incompatível é descartado; evidência de suporte já salva pode ser
   finalizada sem nova leitura do IXC.
12. Após salvar a coleta, enviar à conexão/modelo/esforço escolhidos somente os
    campos operacionais de suporte necessários ao relatório Markdown. O quadro
    financeiro não é enviado à IA interna. Cada lote e etapa de consolidação
    salva o resultado e os contadores antes de avançar.
13. Concluir sem gravação no IXC. A etapa de IA não altera o JSON v4, e o
    relatório Markdown permanece como arquivo separado.

Chamadas IXC passam por `ConnectionsService.execute` e Provider Registry.
Credenciais do IXC permanecem no Secrets Manager; o JSON não exporta segredos.

## Semântica e cobertura

- Datas civis usam `America/Sao_Paulo`; `coletado_em` identifica o instante da
  coleta. Para o mês em andamento, `periodo_efetivamente_consultado` termina na
  data local da coleta e `cobertura_completa` fica `false` até o mês terminar.
- `data_abertura`, `data_fechamento`, `ultima_atualizacao`, datas de análise,
  execução, agenda, reagendamento, prazo e demais campos disponíveis são
  consultados separadamente. A última atualização nunca substitui a abertura.
- Contagens de abertura, fechamento e outros marcos são dimensões separadas e
  podem se sobrepor. O status original permanece como código IXC. `status = A`
  é contado separadamente; outros códigos não são renomeados como abertos.
- O status exportado é o atual no instante da coleta. A fonte consultada não
  fornece cada transição (estado anterior/novo, operador e timestamp), então
  status no fim do mês e reabertura não são reconstruídos.
- O JSON mantém o número de linhas retornadas nas consultas, quantidade de O.S.
  únicas, linhas deduplicadas, cobertura por histórico, vínculos, erros e campos
  indisponíveis. Contagens históricas não se somam a `ordens_principais`.
- A exportação informa o tamanho de página, limite e ordenação usados. Como a
  resposta de listagem do IXC não fornece um total de páginas, o sistema não
  estima essa contagem; informa linhas consultadas e deduplicadas por fonte.
- A duração entre abertura e encerramento é derivada somente quando os campos
  permitem calculá-la. O JSON mantém os valores de data originais, indica a
  precisão, separa datas inválidas/ausentes e mantém durações acima de 30 dias
  fora da média de timestamps completos.
- Histórico complementar é por ID real de cliente em todos os assuntos. IDs de
  contrato-kit e login são dados de comparação; o coletor não declara que duas
  O.S. sejam a mesma demanda, reincidência, duplicidade ou reabertura.
- Todos os campos da linha do IXC, inclusive mensagens, resposta, solução,
  diagnóstico, estrutura e valores originais, são preservados em
  `campos_originais`, exceto valores de campos de credencial. Não se removem
  telefones, nomes, documentos ou detalhes técnicos por heurística nesta coleta.
- `su_oss_chamado` fornece a mensagem e resposta atuais na própria O.S.; esses
  campos não garantem a sequência integral da aba de mensagens/interações.
- O catálogo de assuntos inclui IDs, descrições e campos originais retornados.
  Os IDs de diagnóstico da O.S. são preservados, mas a collection disponível
  não documenta uma consulta do catálogo de diagnósticos; descrição fica nula e
  a limitação é explícita.
- `dados_de_estrutura` referencia os registros com `id_cliente = 2` e O.S. com
  campos de estrutura/POP/equipamento, sem remover os registros ou afirmar sua
  classificação.
- `quadro_financeiro_cliente` existe em toda execução v4. Pode indicar
  `not_triggered`, `not_authorized`, `complete` ou `partial`; esses estados não
  são intercambiáveis com saldo zero. Sem permissão financeira, nenhuma tabela
  financeira é consultada e a seção não expõe dados de clientes.
- A coleta financeira é acionada por O.S. com referência identificada nos
  assuntos, texto, resposta, solução ou campos disponíveis. O assunto ID 6 da
  Newnet aciona por ID mesmo se o catálogo não trouxer o nome. A consulta cobre
  somente títulos em aberto retornados para cada cliente, sem janela de data,
  e consulta todos os contratos atuais desse cliente. O filtro IXC de títulos
  fica registrado no JSON v4. `id_contrato_kit` só é associado a
  `cliente_contrato.id` por igualdade do ID; títulos conservam `id_contrato`,
  `id_contrato_principal` e `id_contrato_avulso` originais.
- O JSON mantém cada título em aberto uma vez por conexão + ID do `fn_areceber`, preserva
  valores originais e status atual e lista relações de renegociação. Grupos por
  contrato guardam referências a IDs de títulos, sem copiar ou somar títulos.
  `id_receber` da O.S. só é relacionado quando o título do mesmo cliente foi
  localizado.
- `cliente_contrato` inclui IDs/descrição/tipo de contrato, status de contrato,
  internet, velocidade e recorrência; datas de ciclo; cobrança, vencimento,
  isenção, fidelidade e parcelas de ativação; cancelamento, desistência e
  negativação com datas, responsáveis, motivos, observações e protocolo;
  suspensão, bloqueio/liberação e situação financeira, quando retornados.
  Endereço, contato, assinatura e geolocalização ficam fora da projeção.
  `fn_areceber` inclui documento, duplicata, nosso número, IDs de
  conta e classificação financeira, competência, emissão/vencimento, valores,
  pagamento/baixa, juros, multas, descontos, status, modalidade e referências
  de renegociação. URLs de gateway, conteúdo de boleto/base64, linha digitável,
  tokens, cartão e assinatura não entram na projeção.
- Campos de `cliente_contrato` e `fn_areceber` são uma fotografia da coleta,
  não um histórico temporal. Datas de baixa/pagamento e valores que constam no
  título são preservados, mas não reconstruem múltiplas movimentações nem o
  saldo exato numa data histórica de cancelamento. A coleção recebida documenta
  `fn_areceber_recebimentos_baixas_novo` como operação de escrita; ela nunca é
  chamada. A disponibilidade de histórico de recebimentos fica explícita como
  indisponível se nenhuma rota de leitura autorizada estiver documentada.
- `cliente_contrato` é projetada por lista de campos financeiros/cancelamento
  permitidos. Tokens, dados de cartão, assinatura e demais campos não
  necessários não são exportados. Campos textuais financeiros removem
  credenciais, URLs, e-mail, CPF/CNPJ e telefone reconhecidos.
- Se uma O.S. principal não tiver `id_cliente`, abertura válida ou a consulta
  histórica falhar, o JSON registra `collection_status` e a limitação daquele
  vínculo. A cobertura fica incompleta.
- A consulta financeira depende da permissão independente
  `isp.support-analysis.finance`; não ter permissão não é interpretado como
  ausência de débito. Falhas de tabela/paginação ficam por cliente em
  `quadro_financeiro_cliente`.
- A IA usa a conexão, o modelo e o esforço escolhidos na barra. Baixo esforço
  pode reduzir tokens de raciocínio; não garante menor custo nem evita limites
  da conta. Um erro de cota marca a execução como falha, mantém a evidência e
  os lotes concluídos, e permite continuar sem repetir a coleta IXC. O Markdown
  é uma síntese separada; o JSON v4 continua sendo a fonte auditável original.
- Relatórios já salvos em esquemas anteriores continuam na lista. Seus JSONs
  podem não conter `campos_originais` completos; a exportação registra a versão
  de origem e essa limitação.

## Documentos associados

- Dicionário de campos: [`ixc-monthly-support-report-data-dictionary.md`](ixc-monthly-support-report-data-dictionary.md).
- Exemplo atual: [`../examples/isp-support-analysis-v4.example.json`](../examples/isp-support-analysis-v4.example.json); exemplo histórico v3 permanece disponível para execuções antigas.
- Records atuais: [`../architecture/records/2026-12-20-cancelar-analise-suporte-ativa.md`](../architecture/records/2026-12-20-cancelar-analise-suporte-ativa.md), [`../architecture/records/2026-12-19-titulos-abertos-coleta-suporte-ixc.md`](../architecture/records/2026-12-19-titulos-abertos-coleta-suporte-ixc.md), [`../architecture/records/2026-12-19-precisao-progresso-financeiro-ixc.md`](../architecture/records/2026-12-19-precisao-progresso-financeiro-ixc.md), [`../architecture/records/2026-12-19-progresso-varredura-financeira-ixc.md`](../architecture/records/2026-12-19-progresso-varredura-financeira-ixc.md) e [`../architecture/records/2026-12-19-quadro-financeiro-coleta-ixc-v4.md`](../architecture/records/2026-12-19-quadro-financeiro-coleta-ixc-v4.md).
