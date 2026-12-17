# Dicionário de dados — relatório mensal IXC

Este documento descreve o contrato que o código usa, não uma promessa de que a
instalação IXC contém todos os valores. Campos ausentes ou vazios permanecem
`null`/vazios e são contados como lacuna. A fonte da API é a collection de
listagem `su_oss_chamado` fornecida para esta revisão.

## Origem e coleta

| Origem/campo IXC | Uso no relatório | Regra |
|---|---|---|
| `su_oss_assunto.id`, `assunto`/`descricao`/`nome`, `tipo` | Catálogo, nome, categoria heurística e filtro da varredura | Listar primeiro, todas as páginas; assunto inativo também é preservado. |
| `su_oss_chamado.id`, `id_assunto`, `id_cliente`, `status` | Identidade da O.S., cliente, assunto e situação atual | O.S. deduplicada por conexão IXC + `id`; os IDs originais são preservados no JSON v2.3. |
| `data_abertura`, `data_fechamento`, `ultima_atualizacao` | Abertura, fechamento e atividade registrada | Cada coluna é consultada separadamente no intervalo para não perder fechamento de mês diferente da abertura. |
| `data_hora_encaminhado`, `data_hora_assumido`, `data_hora_analise` | Marcos de encaminhamento, aceite e análise | Preservados como datas da própria linha; não têm evento/status anterior associado. |
| `data_inicio`, `data_hora_execucao`, `data_final` | Início, execução e finalização técnica registrada | `data_final` não substitui `data_fechamento`. |
| `data_agenda`, `data_agenda_final`, `data_reservada`, `data_reagendar`, `data_prev_final`, `data_prazo_limite` | Planejamento e prazo | Contam como atividade planejada se estiverem no mês. |
| `mensagem`, `mensagem_resposta` | Problema relatado e resposta/fechamento textual | Usados pela IA e exportação após mascaramento de PII. Não são o histórico completo da aba de mensagens. |
| `tipo`, `origem_os_aberta`, `id_estrutura`, `id_cliente` | Classificação do registro | Apenas rótulos reconhecidos e IDs estruturais presentes sustentam classificação; o restante fica `unknown`. |
| `id_contrato_kit`, `id_login`, `id_tecnico`, `setor`, `id_ticket` | Contexto e rastreio | IDs originais ficam no JSON v2.3 para consulta. Referências de serviço usam `connection_id:id`; `id_ticket` permanece como referência técnica da O.S. |
| `id_su_diagnostico`, `id_diagnostico_especifico` | Indica que a O.S. aponta para cadastro de diagnóstico | IDs não são descrições; a collection enviada não identifica a rota/tabela de leitura do catálogo e não se cria causa confirmada a partir deles. |
| `cliente_contrato.id`, `id_cliente`, `contrato`, `status`, `status_internet`, `data_ativacao` | Snapshot do plano/situação atual dos clientes encontrados na coleta | Consulta por lotes de `id_cliente`; IDs do contrato e do cliente permanecem exatos, com `contract_ref` no formato `connection_id:id_contrato`. É fotografia atual, não histórico de contrato/cancelamento. |
| `su_oss_chamado.solucao`, `justificativa_sla_atrasado`, `id_atendente`, `status_pesquisa_satisfacao` | Solução, justificativa de atraso, atendente e status de pesquisa disponíveis na própria O.S. | Texto sanitizado; atendente vira `COLAB-*`; status de pesquisa é preservado como código sem interpretação. |
| `fn_areceber.id_cliente`, `data_vencimento`, `pagamento_data`, `valor`, `valor_aberto`, `status`, `liberado` | Títulos do cliente relacionados a O.S. de cancelamento, se incluídos por perfil autorizado | `isp.support-analysis.finance`; apenas valores necessários, sem dados bancários, documento, linha digitável ou observação. Títulos quitados no mês mostram o valor original do título, não soma de baixas parciais. |
| Histórico complementar: `su_oss_chamado.id_cliente`, `id`, `id_assunto`, `id_contrato_kit`, `id_login`, datas, `status`, `mensagem`, `mensagem_resposta`, `solucao`, `id_tecnico`, `id_atendente`, `setor` | O.S. dos mesmos clientes nos 60 dias antes da abertura de cada O.S. principal, em todos os assuntos | `customer_history.records` liga cada histórico por `primary_order_id`; valida contrato e acesso, inclui nome do assunto pelo catálogo e sanitiza os textos. Históricas não entram na contagem principal. ID de cliente ausente/inválido, data ausente, falha de catálogo ou consulta ficam explícitos. |

## Janela, contagens e status

- O mês usa datas civis de `America/Sao_Paulo`; as datas textuais do IXC são
  preservadas como recebidas. `generated_at` é instante UTC da geração.
- Para a janela de mês + contexto, a consulta usa o filtro IXC `BE` com `P` e
  `P2` em um único `grid_param` por campo de data. A borda final é exclusiva na
  validação local e convertida para 23:59:59 na consulta IXC.
- A janela selecionada é aplicada literalmente entre 30 e 180 dias; 30 dias não
  é convertido silenciosamente para 60.
- Registros com status atual diferente de `F` são consultados à parte, sem
  limite de data, para capturar O.S. ainda abertas. O relatório pode incluir
  O.S. antigas no snapshot; isso não significa atividade no mês.
- `opened_in_month_count`, `closed_in_month_count`, `changed_in_month_count` e
  `planned_in_month_count` são dimensões independentes. A mesma O.S. pode
  compor mais de uma dessas contagens.
- A situação armazenada é a da hora de extração. Não se reconstrói status no
  fim do mês sem um log de transições.

## Candidatos e limites

- `cancellation_candidates`: O.S. cujo assunto foi classificado como
  cancelamento pela heurística; busca fechamentos anteriores do mesmo cliente
  na janela configurada. A data candidata vem de `data_fechamento`; uma O.S.
  aberta sem fechamento não recebe data efetivada. É proximidade temporal, não
  causa comprovada.
- `customer_history.records`: O.S. de todos os assuntos aberta nos 60 dias
  anteriores à abertura de cada O.S. principal. `contract_access_match`
  (`compatible`, `different`, `unknown`) compara os IDs exatos que existem em
  comum de contrato-kit e acesso; compatível só significa que não há conflito
  nos IDs comparáveis, não que seja a mesma demanda ou defeito. `subject_relation`
  registra se o assunto é igual, diferente ou desconhecido. Um histórico do
  mesmo cliente não é tratado automaticamente como reincidência.
- `customer_history_reviews`: a IA compara sintoma, resposta e solução para
  classificar cada par como possível recorrência, possível duplicidade, nova
  demanda ou incerto. Candidatos de recorrência usam fechamento anterior e
  janela de 7, 15 ou 30 dias; nunca equivalem a confirmação.
- O IXC oferece linha do tempo da O.S. no produto. A collection de API recebida
  não identifica sua rota/tabela de leitura; por isso `reopening_assessment`
  marca a relação como não verificável nesta integração até encontrar esse
  contrato. Não significa que o histórico não exista no IXC.
- `status_events`, reabertura confirmada, operador de cada transição, eventos
  de comentário, incidente de rede, confirmação do cliente e vínculo físico:
  indisponíveis no contrato consultado. Não são inferidos.
- `fn_areceber` é opcional e protegido por permissão. O estado de títulos
  abertos é um snapshot da coleta; não reconstrói saldo histórico na data da
  solicitação. A collection consultada não confirma eventos de suspensão nem o
  extrato de baixas parciais.
- Os textos sanitizados ainda devem ser revisados antes de compartilhar fora
  da instalação; mascaramento automático não garante remoção de qualquer dado
  pessoal escrito de forma atípica.

## Campos do JSON externo

O único JSON exportado preserva os IDs reais de conexão, cliente, O.S., assunto,
contrato-kit, acesso, técnico e atendente para consulta direta no IXC. Os campos
`*_ref` de cliente/serviço usam os IDs exatos, isolados ou combinados como
`connection_id:id`; não geram apelidos como `CLI-0001`. Documentos, telefones,
e-mails e credenciais reconhecidos são mascarados no texto livre antes da
análise/exportação.
