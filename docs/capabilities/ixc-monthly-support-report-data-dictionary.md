# Dicionário — coleta mensal de suporte IXC v5

Este dicionário define o JSON de evidências exportado pela coleta. Ele mantém
IDs reais do IXC e textos originais disponíveis, retirando senhas e credenciais.
Não classifica causas nem reincidência.

## Fontes

| Fonte | Regra de leitura |
|---|---|
| su_oss_assunto | Catálogo de IDs, nomes e campos originais por conexão. Nomes do catálogo identificam os assuntos de cancelamento e retirada de material. |
| su_oss_chamado — principal | Somente status F e data_fechamento válida dentro do mês/ano selecionado. Deduplicação por conexão IXC + id. |
| su_oss_chamado — histórico técnico | Todos os assuntos do mesmo id_cliente real; 30 dias antes da abertura da principal até o fechamento dela. Inclui OS aberta durante a execução. Não aumenta o total principal. |
| su_oss_chamado — complementos de cancelamento/retirada | Todos os registros de assunto Cancelamento ou Retirada de material encontrados para clientes com O.S. principal desses assuntos. A seção preserva IDs de cliente, contrato, login, assunto e OS principal relacionada. |
| su_oss_chamado — estrutura | Mantém O.S. do cadastro id_cliente 2 no universo principal e em consultas complementares de estrutura. Campos de POP, equipamento e infraestrutura ficam no original. |
| cliente_contrato | Consultado somente para clientes com O.S. principal de cancelamento ou retirada de material e permissão financeira. |
| fn_areceber | Títulos em aberto do cliente elegível, sem limite de data, conforme a regra de boleto aberto descrita abaixo. |

## Universo principal e validação

O intervalo do mês selecionado é [primeiro dia 00:00:00, primeiro dia do próximo
mês 00:00:00), no fuso America/Sao_Paulo. O principal exige status F e
data_fechamento válida no intervalo. Datas de abertura, atualização, agenda,
início ou execução não substituem fechamento. Status atual diferente de F e
registros sem fechamento válido não são exportados.

O JSON contém contagens de linhas consultadas, IDs únicos exportados, linhas
deduplicadas, linhas descartadas por status e limitações por fonte. O exportador
revalida status F, fechamento dentro do mês e unicidade antes de baixar. Uma
inconsistência interrompe a exportação para não publicar contagem enganosa.

## Campos de O.S. e disponibilidade

ordens_principais_fechadas e os registros completos das seções complementares
mantêm os campos retornados em campos_originais. Campos explícitos incluem:

- IDs da conexão, OS, cliente, contrato-kit, login, assunto, diagnóstico,
  estrutura, técnico e atendente;
- setor e tipo;
- mensagem de abertura, mensagem de resposta, solução e diagnóstico retornado;
- status e datas originais de abertura, fechamento, encaminhamento, análise,
  início, execução, agendamento, finalização e última atualização.

disponibilidade_dos_campos usa present, empty ou not_returned. Valores vazios
não são convertidos em causa, ação ou resultado. IDs de diagnóstico são
preservados; descrição de catálogo não é inventada se a consulta correspondente
não existir.

## Histórico técnico

historico_tecnico_clientes.registros_unicos guarda cada O.S. histórica uma vez
por conexão IXC + id. Cada registro histórico mantém campos originais, cliente,
assunto, contrato, login, técnico, abertura, fechamento, resposta, solução e
status. historico_tecnico_clientes contém também os vínculos por OS principal.

relation_to_primary diferencia opened_before_primary de opened_during_primary.
A segunda categoria representa O.S. cuja abertura ocorreu após a abertura
principal e até seu fechamento. O recorte não inclui O.S. abertas após o
fechamento da principal. Falta de cliente, abertura ou consulta gera estado de
coleta e limitação explícitos.

vinculos_entre_os contém relação temporal e vínculo de cada OS principal com a
histórica, mais links para OS complementares de cancelamento/retirada. Uma
mesma OS histórica pode estar ligada a várias principais sem cópia do registro
original. IDs de contrato e login ficam disponíveis para comparação; não há
conclusão automática de reincidência ou igualdade de serviço.

## Cancelamento e retirada de material

cancelamentos_e_retiradas_relacionados registra o estado da consulta
(complete, partial ou not_triggered), linhas consultadas, registros únicos,
deduplicações, erros e limitação. O escopo são os clientes que têm OS principal
de assunto Cancelamento ou Retirada de material. A coleta relacionada procura
esses dois assuntos do mesmo cliente. Ela não soma registros complementares na
quantidade de ordens principais.

Cada registro conserva os campos originais e lista os vínculos com principais.
A ligação por contrato/login só é indicada quando os IDs permitem comparar os
valores; cliente igual, isoladamente, não prova que seja o mesmo contrato ou
equipamento.

## Quadro financeiro

quadro_financeiro_cliente é consultado apenas para clientes com OS principal de
cancelamento ou retirada de material e quando a permissão
isp.support-analysis.finance está ativa. O histórico, os outros assuntos, textos
de OS técnica ou administrativa e os complementos isolados não acionam
financeiro. Cancelamento e retirada do mesmo cliente geram uma consulta por
conexão + id_cliente.

O objeto declara `schema_versao = newnet-ixc-support-financial/1.2` e relaciona
as OS que acionaram a consulta em `ordens_acionadoras`. Esse vínculo é definido
pelo assunto da OS principal, não por um campo `id_receber` preenchido.

fn_areceber aplica na origem:

| Campo | Operador | Valor |
|---|---|---|
| liberado | = | S |
| status | != | C |
| status | != | R |

Essa regra significa títulos liberados e que não estejam cancelados nem
recebidos/baixados, usada também por financeiro.boleto_aberto. A consulta não
limita o intervalo de emissão ou vencimento: títulos abertos antigos continuam
incluídos, assim como os a vencer. Títulos pagos/baixados/cancelados não são
consultados nesta seleção. Ausência de id_receber na lista não prova que o ID
seja inexistente; pode representar título fora da seleção aberta.

saldos_por_vencimento compara data_vencimento com a data local da coleta:

- vencidos: data anterior à coleta;
- a_vencer_ou_no_vencimento: data igual ou posterior;
- sem_data_de_vencimento: valor separado, sem classificação inferida.

São contados somente títulos abertos retornados que tenham valor_aberto maior
que zero. Títulos são deduplicados por conexão IXC + id. A exportação mantém
contratos, títulos, campos de pagamento presentes, referências e limitações sem
somar o mesmo título várias vezes. Os dados são um snapshot; não reconstroem o
saldo que existia no dia de uma OS antiga.

status financeiro complete significa consulta paginada completa dentro do
escopo de títulos em aberto, não histórico completo de fn_areceber.
not_triggered significa que nenhuma OS principal elegível acionou financeiro;
not_authorized significa que não havia permissão; partial e failed expõem as
limitações por cliente/fonte. Nenhum desses estados equivale a saldo zero.

## Catálogos, estrutura e limitações

catalogos_disponiveis.assuntos inclui ID, nome e campos originais por conexão.
catalogos_disponiveis.diagnosticos informa a disponibilidade real; IDs citados
pela O.S. permanecem mesmo quando a descrição não está disponível.

dados_de_estrutura mantém O.S. de id_cliente 2 e O.S. com campos de POP,
estrutura e equipamento. Quando um registro já está em ordens principais ou no
histórico único, a seção estrutural usa referências em vez de copiar o registro.

limitacoes_da_coleta distingue consultas parciais/indisponíveis, campos não
retornados, campo vazio, ausência de resultados, restrições de paginação,
catálogo não acessível e falta de fonte para histórico integral de interações ou
transições de status.

## Seções do schema v5

1. metadados_da_coleta
2. filtros_e_cobertura
3. ordens_principais_fechadas
4. historico_tecnico_clientes
5. cancelamentos_e_retiradas_relacionados
6. quadro_financeiro_cliente
7. vinculos_entre_os
8. dados_de_estrutura
9. catalogos_disponiveis
10. limitacoes_da_coleta

Execuções antigas continuam exportáveis com schema_original_da_execucao e
limitações próprias; não são promovidas silenciosamente a v5.

## Referências

- Capability Contract: ixc-monthly-support-report.md.
- Exemplo v5: ../examples/isp-support-analysis-v5.example.json.
- Capability histórica v4 e v3 fica nos registros de releases anteriores.
