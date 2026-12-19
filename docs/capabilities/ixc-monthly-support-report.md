---
schema: prompt-framework/v1
id: ia-studio.capability.ixc-monthly-support-report
kind: capability
version: 3.0.0
status: in-progress
title: Coleta mensal de suporte por O.S. do IXC
policy_refs:
  - workflow.capability-contract@1.0.0
  - workflow.architecture-baseline@1.0.0
baseline_ref: docs/architecture-baseline.md
owners: [robson]
reviewers: [robson]
reviewed_at: "2026-12-18"
change_reason: Restaurar a barra de modelo/esforço e a análise de IA em Markdown separado, preservando sem alteração o JSON v3 de evidências originais.
---

# Capability Contract — coleta mensal de suporte por O.S. do IXC

## Objetivo e fronteira

Coletar os registros de suporte do IXC e entregar um JSON v3 fiel para análise
externa e interativa, junto de um relatório Markdown gerado pela conexão de IA
selecionada. O painel permite escolher conexão, modelo e esforço, iniciar,
acompanhar, continuar, baixar e excluir execuções. O relatório Markdown é
separado: não modifica nem acrescenta campos ao JSON de evidências.

A consulta é somente leitura e usa `su_oss_assunto` e `su_oss_chamado`. Não
altera dados do ERP e não substitui `ixc-ticket-analysis`, que consulta até
cinco `su_ticket` recentes por cliente.

## Atores, entradas e saída

| Elemento | Definição |
|---|---|
| Ator | Usuário local com `isp.support-analysis.run`; leitura exige `isp.support-analysis.read`; exclusão exige `isp.support-analysis.manage`. |
| Entrada | Mês de 2026, janela histórica de 30, 60 ou 90 dias, todos os assuntos ou um assunto de uma conexão IXC; conexão de IA, modelo e esforço escolhidos. |
| Catálogo | Todos os registros de `su_oss_assunto` são listados antes da coleta; a seleção por assunto restringe apenas as O.S. principais. |
| Fonte principal | `su_oss_chamado`, consultada por cada campo temporal disponível, dentro do mês efetivamente coberto, e por `status = A` para capturar abertas antigas. |
| Histórico de cliente | `su_oss_chamado`, todos os assuntos, filtrado pelo ID real do cliente e por `data_abertura` entre a janela escolhida antes de cada O.S. principal e a data local da coleta. |
| Saída | JSON v3 intacto com `metadados_da_coleta`, `filtros_e_cobertura`, `ordens_principais`, `historico_clientes`, `vinculos_entre_os`, `dados_de_estrutura`, `catalogos_disponiveis` e `limitacoes_da_coleta`; relatório textual da IA em Markdown separado. |
| Identidade | IDs reais da conexão, O.S., cliente, contrato-kit, acesso/login, assunto, técnico e atendente são preservados. Nenhum pseudônimo é gerado. |

Execuções são selecionáveis na lista e oferecem download do JSON, download do
Markdown quando disponível e exclusão permanente quando terminal. A tela não
renderiza o conteúdo do relatório nem métricas/classificações. Execuções ativas
mostram percentual aproximado pelo avanço das etapas; falhas podem ser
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
9. Salvar checkpoint depois de cada assunto concluído, incluindo O.S. redigidas,
   totais e assinatura do catálogo/escopo. **Continuar coleta** verifica essa
   assinatura e retoma no próximo assunto ainda não coletado. Se o escopo mudou,
   o checkpoint incompatível é descartado; evidência v3 completa pode ser
   finalizada sem nova leitura do IXC.
10. Após salvar a coleta, enviar à conexão/modelo/esforço escolhidos os campos
    operacionais necessários para gerar o relatório Markdown. Credenciais e
    dados pessoais dispensáveis são removidos do texto enviado. Cada lote e
    etapa de consolidação salva o resultado e os contadores antes de avançar.
11. Concluir sem gravação no IXC. A etapa de IA não altera o JSON v3, e o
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
- Se uma O.S. principal não tiver `id_cliente`, abertura válida ou a consulta
  histórica falhar, o JSON registra `collection_status` e a limitação daquele
  vínculo. A cobertura fica incompleta.
- O contrato não consulta cliente_contrato, fn_areceber, dados financeiros,
  incidentes de rede, logs de eventos, confirmação do cliente ou tabelas não
  presentes nas fontes autorizadas.
- A IA usa a conexão, o modelo e o esforço escolhidos na barra. Baixo esforço
  pode reduzir tokens de raciocínio; não garante menor custo nem evita limites
  da conta. Um erro de cota marca a execução como falha, mantém a evidência e
  os lotes concluídos, e permite continuar sem repetir a coleta IXC. O Markdown
  é uma síntese separada; o JSON v3 continua sendo a fonte auditável original.
- Relatórios já salvos em esquemas anteriores continuam na lista. Seus JSONs
  podem não conter `campos_originais` completos; a exportação registra a versão
  de origem e essa limitação.

## Documentos associados

- Dicionário de campos: [`ixc-monthly-support-report-data-dictionary.md`](ixc-monthly-support-report-data-dictionary.md).
- Exemplo da exportação: [`../examples/isp-support-analysis-v3.example.json`](../examples/isp-support-analysis-v3.example.json).
- Record de implementação: [`../architecture/records/2026-12-18-coleta-json-suporte-ixc-v3.md`](../architecture/records/2026-12-18-coleta-json-suporte-ixc-v3.md).
