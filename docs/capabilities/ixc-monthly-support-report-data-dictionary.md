# Dicionário — coleta mensal de suporte IXC v4

Este dicionário descreve o JSON operacional gerado pelo sistema. A coleta não
classifica defeitos, causas, reincidências ou resultados e não chama uma IA. Os
campos de origem são mantidos em `campos_originais`; somente campos de
credenciais são removidos ou mascarados. IDs são os valores reais retornados
pelo IXC.

## Fontes e identificação

| Fonte | Campos considerados | Regra |
|---|---|---|
| `su_oss_assunto` | Todos os campos retornados, incluindo ID, assunto/descrição, tipo e campos originais | O catálogo é consultado antes da coleta. No escopo de um assunto, o catálogo completo é consultado para rotular o histórico. Falha e cobertura parcial são declaradas por conexão. |
| `su_oss_chamado` — principal | Todos os campos retornados pela leitura, sem projeção destrutiva; IDs, mensagens, resposta, solução, diagnóstico, responsáveis, setor, estrutura, valores e datas permanecem em `campos_originais` | Deduplicação por ID da conexão IXC + `id`. Os campos de credencial removidos pelo provider/sanitizador não são exportados. |
| `su_oss_chamado` — histórico | O mesmo registro original e todos os campos retornados | Consulta por `id_cliente` real, sem filtro de assunto, vinculada à O.S. principal. O JSON armazena cada O.S. histórica única uma vez. |
| `su_oss_chamado` — estrutura | O.S. do `id_cliente = 2`, sem excluir as que têm dados de POP/equipamento/estrutura | Em “todos os assuntos”, os dados vêm da varredura principal. Ao escolher um assunto, há uma consulta complementar do cadastro 2 em todos os assuntos para o período; falha é explícita. |

O IXC pode devolver campos ausentes, `null` ou string vazia. Cada O.S. possui
`disponibilidade_dos_campos`: `present`, `empty` ou `not_returned`. O mapa cobre
campos esperados e também os campos encontrados na própria resposta. Os valores
de `campos_originais` preservam o conteúdo bruto já redigido de credenciais.

## Quadro financeiro do cliente

O v4 acrescenta `quadro_financeiro_cliente`, com coleta somente leitura
condicionada à permissão `isp.support-analysis.finance` e a um gatilho em O.S.
principal ou histórica. O assunto com nome de cancelamento ou ID 6 da Newnet
sempre aciona a consulta, mesmo que `id_receber` esteja vazio/zerado ou o nome
não tenha sido retornado.
Também são examinados abertura, resposta, solução, `id_receber` e campos
textuais disponíveis para cancelamento/rescisão, retirada/devolução de material,
inadimplência, cobrança, renegociação, valores proporcionais, juros, multas,
descontos, isenções e bloqueio financeiro.

| Fonte | Seleção e campos projetados | Integridade |
|---|---|---|
| `cliente_contrato` | IDs reais do cliente/contrato, contrato principal, filial, tipo, venda e responsáveis; descrição e tipo de contrato; status de contrato, internet, velocidade e recorrência; cadastro, assinatura, ativação, atualização, expiração, renovação, retomada e permanência; cobrança, carteira, vencimento, isenção, fidelidade e valores/parcelas de ativação; cancelamento, desistência e negativação (datas, responsáveis, motivos, observações, origem e protocolo); suspensão, bloqueio/desbloqueio, liberações e restrições automáticas; `pago_ate_data`, situação financeira, parcelas em atraso e datas de inadimplência | Consulta paginada por `id_cliente`; cada linha precisa retornar exatamente o cliente solicitado. A projeção inclui somente campos operacionais, financeiros e de ciclo contratual; endereço, contato, geolocalização, foto, assinatura e credenciais não entram. Textos financeiros são redigidos para remover URLs, credenciais, e-mail, documentos e telefones reconhecidos. |
| `fn_areceber` | Somente títulos em aberto no instante da coleta; IDs de título/cliente/contratos/conta; documento, duplicata e nosso número; parcela/competência, emissão/vencimento/cancelamento, valores original/em aberto/recebido, crédito/pagamento/baixa, desconto, juros, multas, status, tipo/forma de cobrança, sinais de estorno/recebimento e referências de renegociação | Consulta paginada por `id_cliente` com filtros IXC `liberado = S`, `status != C` e `status != R`; não filtra por data. Essa é a regra já usada pelo sistema para boleto em aberto. Títulos fechados/cancelados/recebidos/baixados não são consultados nem exportados. Deduplicação por conexão IXC + ID do título. Falha, paginação truncada ou linha de outro cliente deixa o estado parcial/falhou, nunca “zero”. URLs de gateway, conteúdo de boleto/base64 e linha digitável (código que permite pagar o título) não são exportados. |

`quadro_financeiro_cliente.status` pode ser `complete`, `partial`,
`not_authorized` ou `not_triggered`. Cada cliente apresenta estado/linhas/limitações
separados para contratos e títulos. `complete` significa cobertura completa
dentro do escopo de títulos em aberto, não todos os registros históricos de
`fn_areceber`. `titulos` mantém cada título aberto
retornado uma vez; `grupos_por_contrato` referencia IDs dos títulos sem duplicá-los. A
igualdade exata entre `id_contrato_kit` da O.S. e `cliente_contrato.id` é exigida
antes de afirmar o vínculo. Os campos `id_contrato`, `id_contrato_principal` e
`id_contrato_avulso` do título permanecem separados; o grupo só associa um
contrato quando há exatamente um ID positivo entre eles. Se houver mais de um,
preserva os valores originais e registra a ambiguidade, sem escolher um. O objeto
`selecao_de_titulos` registra os filtros IXC aplicados quando a consulta de
títulos foi executada; fica nulo se não houve gatilho financeiro ou permissão.
`id_receber` da O.S. só
é ligado quando o título consta entre os abertos retornados para o mesmo cliente;
se não constar, isso não prova que o ID inexiste, pois pode estar fechado,
cancelado, recebido/baixado ou indisponível.

Os valores e datas de pagamento presentes em `fn_areceber` são mantidos em
`pagamentos_e_baixas` e nos campos originais do título como snapshot do instante
da consulta; isso não é histórico de cada recebimento. `situacao_na_data_da_coleta`
identifica o instante desse snapshot. A
collection entregue não documenta uma rota autorizada de leitura das
movimentações/baixas; `fn_areceber_recebimentos_baixas_novo` é uma rota de
escrita e não é chamada. A situação financeira numa data antiga de O.S. é
marcada como não reconstruível. Renegociações permanecem como referências
originais; títulos fechados/baixados ficam fora da lista e não são somados.

Sem permissão, a seção indica `not_authorized` e não devolve dados financeiros.
Campos textuais financeiros removem credenciais, URLs, e-mail, CPF/CNPJ e
telefone reconhecidos. IDs IXC reais permanecem disponíveis para auditoria.

## Período, inclusão e contagens

- O período usa datas civis de `America/Sao_Paulo`. `coletado_em` é o instante
  ISO da extração; `periodo_efetivamente_consultado` termina no último dia local
  coberto. Mês ainda em curso tem `mes_completo: false`.
- A API consulta, separadamente, cada campo temporal disponível na linha da O.S.
  (`data_abertura`, `data_fechamento`, `ultima_atualizacao`, análise, execução,
  agenda, reagendamento, prazo e demais campos conhecidos). A atualização nunca
  é tratada como abertura.
- Também consulta o status atual `A`, sem filtro de data. O.S. antigas ainda
  abertas podem constar em `ordens_principais`; `atividade_no_periodo` mostra se
  houve algum marco dentro do mês. Nenhuma transição histórica é inferida.
- A mesma O.S. pode ter abertura, fechamento e outros marcos no período. As
  contagens são dimensões sobrepostas e são reconciliáveis com as O.S.
  individuais. `linhas_retornadas_por_fonte` diferencia consultas principais,
  históricas e complementares de estrutura; `quantidade_os_unicas...` não soma
  novamente uma O.S. repetida em várias consultas.
- `status_atual` é o valor devolvido pelo IXC na extração. `A` é contado como
  aberto. Outros códigos permanecem sem tradução automática.
- `duracao_abertura_ao_encerramento_calculada` usa `data_abertura` e, quando
  disponível, `data_fechamento`; na falta deste, usa `data_final` somente com
  status atual `F`. Exporta os campos e valores originais usados, precisão,
  resultado em dias/horas/minutos e erros de data. `campos_originais` continua
  sendo a referência de auditoria. A média considera apenas timestamps com
  hora/minuto/segundo completos e até 30 dias; casos excepcionais ficam
  separados, sem serem descartados da O.S.
- `tempos_de_atendimento` contém os totais desses cálculos e as limitações de
  precisão. Não altera o status IXC nem afirma causa, qualidade ou resultado.

## Histórico por cliente

Para cada O.S. principal com `id_cliente` e `data_abertura` utilizáveis, o
sistema consulta O.S. de todos os assuntos entre 30, 60 ou 90 dias (conforme a
janela selecionada) antes dessa abertura e o fim da data local da coleta.
Inclui O.S. anteriores e posteriores à principal. `periodo.lookback_days`,
`customer_history.lookback_days` e `filters.history_days_before_each_primary`
registram o valor efetivamente escolhido.
O recorte por contrato (`id_contrato_kit`) e acesso (`id_login`) fica visível
para análise externa; não decide se duas O.S. são o mesmo serviço ou problema.

- `historico_clientes.registros_unicos`: cada registro histórico fora da seção
  principal aparece uma vez, com seus campos originais.
- `historico_clientes.registros_que_tambem_constam_em_ordens_principais`:
  referências para não duplicar a O.S. original.
- `dados_de_estrutura.registros_ja_incluidos_em_historico_clientes`: referência
  a uma O.S. estrutural cujo registro completo já está no histórico único.
- `vinculos_entre_os`: uma relação por par O.S. principal/histórica, incluindo
  limites temporais e estado da consulta. A mesma O.S. pode ter vários vínculos,
  sem cópia do registro original.
- ID de cliente inválido, data de abertura ausente ou falha de consulta deixam
  o vínculo explícito e tornam a cobertura parcial.
- Não são calculadas reincidência, duplicidade, continuidade, reabertura ou
  equivalência de serviço.

## Estrutura e catálogos

`dados_de_estrutura.registros_completos` contém campos originais das O.S. do
cadastro 2 que ainda não aparecem em outra seção. O.S. já presentes em
`ordens_principais` ou em `historico_clientes.registros_unicos` aparecem como
referências nessa seção, sem cópia dos campos. As O.S. principais de outros
clientes com campos de estrutura também são apontadas com os nomes desses
campos. Nada é classificado como POP ou assinante por heurística.

`filtros_e_cobertura.paginacao` registra tamanho de página, limite e ordenação
usados. O IXC não devolve total de páginas no envelope de listagem; por isso,
as linhas retornadas e deduplicadas são exibidas por fonte, sem estimar páginas
que não foram informadas pela API.

`catalogos_disponiveis.assuntos` contém IDs, descrições e campos originais do
catálogo. IDs de diagnóstico são preservados dentro da O.S. e listados em
`catalogos_disponiveis.diagnosticos`; descrição só será preenchida se houver
consulta autorizada ao catálogo. A collection entregue para este trabalho não
identifica essa consulta, portanto o catálogo é marcado como não consultado.

## Schema do JSON

O único arquivo exportado para novas execuções é
`newnet-ixc-support-collection/4.0`, com as seções:

1. `metadados_da_coleta`
2. `filtros_e_cobertura`
3. `ordens_principais`
4. `historico_clientes`
5. `vinculos_entre_os`
6. `dados_de_estrutura`
7. `quadro_financeiro_cliente` (`titulos`, `grupos_por_contrato`,
   `pagamentos_e_baixas`, `referencias_de_renegociacao`,
   `situacao_na_data_do_evento` e situação snapshot na coleta)
8. `catalogos_disponiveis`
9. `limitacoes_da_coleta`

Execuções antigas continuam exportáveis, mas recebem `schema_original_da_execucao`,
`cobertura_completa: false` e uma limitação indicando que podem não conter os
campos originais completos. Execuções v3 permanecem exportadas como v3 e
declaram que o financeiro não foi consultado; não são promovidas silenciosamente
a v4.

## Limites de origem

- `su_oss_chamado` entrega a mensagem e resposta atuais da linha. Isso não prova
  que a resposta contém toda a aba de interações/comentários do IXC.
- A collection recebida não documenta endpoint/tabela autorizado para eventos
  de status nem catálogo de diagnósticos. O sistema não inventa histórico,
  diagnóstico ou descrição.
- Uma falha de catálogo, histórico ou consulta estrutural é exposta na cobertura
  e em `limitacoes_da_coleta`; nunca transforma uma resposta parcial em cobertura
  completa.
- A coleta é somente leitura e não altera o IXC. A etapa de IA/Markdown existente
  permanece separada e não recebe o quadro financeiro.

## Referências

- Contrato: [`ixc-monthly-support-report.md`](ixc-monthly-support-report.md).
- Exemplo v4: [`../examples/isp-support-analysis-v4.example.json`](../examples/isp-support-analysis-v4.example.json).
- Exemplo legado v3: [`../examples/isp-support-analysis-v3.example.json`](../examples/isp-support-analysis-v3.example.json).
