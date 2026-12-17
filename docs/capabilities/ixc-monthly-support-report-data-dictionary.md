# Dicionário de dados — relatório mensal IXC

Este documento descreve o contrato que o código usa, não uma promessa de que a
instalação IXC contém todos os valores. Campos ausentes ou vazios permanecem
`null`/vazios e são contados como lacuna. A fonte da API é a collection de
listagem `su_oss_chamado` fornecida para esta revisão.

## Origem e coleta

| Origem/campo IXC | Uso no relatório | Regra |
|---|---|---|
| `su_oss_assunto.id`, `assunto`/`descricao`/`nome`, `tipo` | Catálogo, nome, categoria heurística e filtro da varredura | Listar primeiro, todas as páginas; assunto inativo também é preservado. |
| `su_oss_chamado.id`, `id_assunto`, `id_cliente`, `status` | Identidade da O.S., cliente, assunto e situação atual | O.S. deduplicada por conexão IXC + `id`; cliente vira `CLI-*` no JSON. |
| `data_abertura`, `data_fechamento`, `ultima_atualizacao` | Abertura, fechamento e atividade registrada | Cada coluna é consultada separadamente no intervalo para não perder fechamento de mês diferente da abertura. |
| `data_hora_encaminhado`, `data_hora_assumido`, `data_hora_analise` | Marcos de encaminhamento, aceite e análise | Preservados como datas da própria linha; não têm evento/status anterior associado. |
| `data_inicio`, `data_hora_execucao`, `data_final` | Início, execução e finalização técnica registrada | `data_final` não substitui `data_fechamento`. |
| `data_agenda`, `data_agenda_final`, `data_reservada`, `data_reagendar`, `data_prev_final`, `data_prazo_limite` | Planejamento e prazo | Contam como atividade planejada se estiverem no mês. |
| `mensagem`, `mensagem_resposta` | Problema relatado e resposta/fechamento textual | Usados pela IA e exportação após mascaramento de PII. Não são o histórico completo da aba de mensagens. |
| `tipo`, `origem_os_aberta`, `id_estrutura`, `id_cliente` | Classificação do registro | Apenas rótulos reconhecidos e IDs estruturais presentes sustentam classificação; o restante fica `unknown`. |
| `id_contrato_kit`, `id_login`, `id_tecnico`, `setor`, `id_ticket` | Contexto e rastreio | Referências de contrato-kit, acesso, colaborador/equipe são pseudonimizadas quando exportadas. `id_ticket` permanece como referência técnica da O.S. |
| `id_su_diagnostico`, `id_diagnostico_especifico` | Indica que a O.S. aponta para cadastro de diagnóstico | IDs não são descrições; o catálogo ainda não é consultado e não se cria causa confirmada a partir deles. |
| `cliente_contrato.id`, `id_cliente`, `contrato`, `status`, `status_internet`, `data_ativacao` | Snapshot do plano/situação atual dos clientes encontrados na coleta | Consulta por lotes de `id_cliente`; `id` vira `CONTRATO-*`. É fotografia atual, não histórico de contrato/cancelamento. |

## Janela, contagens e status

- O mês usa datas civis de `America/Sao_Paulo`; as datas textuais do IXC são
  preservadas como recebidas. `generated_at` é instante UTC da geração.
- Para a janela de mês + contexto, a consulta usa o filtro IXC `BE` com `P` e
  `P2` em um único `grid_param` por campo de data. A borda final é exclusiva na
  validação local e convertida para 23:59:59 na consulta IXC.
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
- `recurrence_candidates`: mesma conexão, cliente e assunto após fechamento,
  em janela de 7, 15 ou 30 dias. Não prova mesmo sintoma ou reincidência.
- `status_events`, reabertura confirmada, operador de cada transição, eventos
  de comentário, incidente de rede, confirmação do cliente e vínculo físico:
  indisponíveis no contrato consultado. Não são inferidos.
- `fn_areceber` e eventos de pagamento/suspensão não fazem parte da coleta do
  relatório nesta versão. `cliente_contrato` não substitui o histórico
  financeiro.
- Os textos sanitizados ainda devem ser revisados antes de compartilhar fora
  da instalação; mascaramento automático não garante remoção de qualquer dado
  pessoal escrito de forma atípica.

## Campos do JSON externo

O exportador substitui IDs da conexão por `CONN-*`, IDs de cliente por
`CLI-*` e IDs de contrato por `CONTRATO-*`. IDs de O.S. e assunto continuam
visíveis para reconciliação com o IXC. O campo `connection_id` interno não é
incluído no JSON baixado; a relação usa `connection_ref`.
