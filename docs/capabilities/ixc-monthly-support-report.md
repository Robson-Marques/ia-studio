---
schema: prompt-framework/v1
id: ia-studio.capability.ixc-monthly-support-report
kind: capability
version: 1.4.0
status: in-progress
title: Relatório mensal de suporte por O.S. do IXC
policy_refs:
  - workflow.capability-contract@1.0.0
  - workflow.architecture-baseline@1.0.0
baseline_ref: docs/architecture-baseline.md
owners: [robson]
reviewers: [robson]
reviewed_at: "2026-12-18"
change_reason: Histórico entre assuntos, exportação com IDs exatos, detalhamento apenas nos arquivos, exclusão auditada de análises terminais e percentual aproximado de progresso.
---

# Capability Contract — relatório mensal de suporte por O.S. do IXC

## Objetivo e fronteira

Gerar, sob demanda, uma análise de um mês de 2026. O fluxo lista primeiro os
assuntos de cada conexão IXC escolhida e depois consulta as O.S. por assunto,
incluindo registros abertos, finalizados ou com outro marco no período. Para
cada O.S. principal, consulta também as O.S. dos mesmos clientes nos 60 dias
anteriores à abertura, sem restringir assunto. Histórico complementar fica em
`customer_history` e não altera as contagens do assunto. O relatório organiza
evidências por ID original de cliente, contrato, acesso, assunto e O.S. para
consulta no IXC e revisão gerencial.

O relatório lê `su_oss_assunto`, `su_oss_chamado` e um snapshot atual de
`cliente_contrato` para os clientes encontrados na coleta. Ele não grava no IXC
e não substitui `ixc-ticket-analysis`,
que consulta até cinco `su_ticket` recentes por cliente.

## Atores, entradas e saídas

| Elemento | Definição |
|---|---|
| Ator | Usuário local com `isp.support-analysis.run`; leitura exige `isp.support-analysis.read`, exclusão exige `isp.support-analysis.manage` e financeiro requer também `isp.support-analysis.finance`. |
| Entrada | Mês de 2026, janela anterior de 30–180 dias (padrão 90), todas as conexões IXC ativas ou uma conexão + assunto, conexão/modelo/esforço de IA persistidos na execução e opção financeira explícita. |
| Fonte de assuntos | `su_oss_assunto`, paginada por conexão, incluindo assuntos inativos para preservar histórico. |
| Fonte de suporte | `su_oss_chamado`, consultada por `id_assunto` e por cada campo de data conhecido, além do snapshot atual de status não finalizado. |
| Fonte contratual | `cliente_contrato`, para clientes identificados na coleta; consulta por lotes de `id_cliente IN (...)`. |
| Fonte financeira | Opcional: `fn_areceber` apenas para clientes com O.S. de cancelamento; a leitura de valores exige permissão própria e IDs IXC são mantidos na exportação. |
| Saída | Relatório Markdown e JSON v2.3 com totais por assunto, histórico de cliente entre assuntos, mensagens/respostas sanitizadas, status, análise individual, candidatos a recorrência/cancelamento e lacunas explícitas. |
| Identidade de evidência | Exportação única preserva IDs IXC de cliente, O.S., contrato-kit, acesso, assunto e conexão. Referências de cliente/serviço usam os IDs exatos ou `connection_id:id`; não são apelidos pseudonimizados. |

O painel mantém os controles de geração, o progresso e o histórico compacto das
execuções salvas. Cada execução concluída oferece um arquivo Markdown para
apresentação e um JSON completo para análise com IA. Resumos, métricas,
categorias, padrões e evidências não são duplicados na tela; permanecem nos
arquivos exportados. O seletor mostra apenas o nome amigável do assunto e o nome
cadastrado da conexão de IA; os IDs operacionais continuam nas exportações.
O percentual exibido durante a execução é uma estimativa derivada da etapa e dos
lotes concluídos; não representa uma previsão de tempo. Exclusão permanente
somente é permitida para análises concluídas ou com falha, exige
`isp.support-analysis.manage`, confirmação e auditoria. Itens em fila/execução
não podem ser removidos.

## Fluxo e segurança

1. Criar execução persistente e enfileirar o job com ID idempotente.
2. Resolver as conexões IXC ativas conforme o escopo salvo.
3. Listar todos os assuntos antes da coleta de O.S., percorrendo páginas até a
   última página incompleta.
4. Para cada conexão + assunto, consultar `su_oss_chamado` por todos os campos
   temporais expostos pela collection IXC (`data_abertura`, encaminhamento,
   aceite, análise, início/fim de execução, fechamento, agenda, reagendamento,
   previsão, prazo e `ultima_atualizacao`) na janela. Consultar também registros
   cujo status atual não seja `F`, inclusive O.S. abertas antes da janela.
   Validar localmente os filtros e deduplicar por conexão + ID.
5. Não afirmar cobertura completa se filtro, paginação ou projeção de identidade
   falhar. Snapshot de contratos falho é contabilizado como incompleto e não
   invalida as O.S. já lidas.
6. Para as O.S. com atividade no mês do assunto escolhido, consultar `su_oss_chamado`
   por `id_cliente IN (...)` e `data_abertura` dos 60 dias anteriores à abertura
   de cada O.S. principal. Esta leitura não aplica filtro de assunto; percorre
   páginas, deduplica por conexão + ID, rotula o assunto pelo catálogo IXC e
   salva cada lista em `customer_history.records`, ligada a `primary_order_id`.
   A janela histórica não soma no volume principal do assunto.
7. Comparar `id_contrato_kit` e `id_login` entre O.S. principal e histórica.
   Qualquer ID preenchido e divergente marca outro serviço; sem ID comum, o
   vínculo fica `unknown`. A IA só avalia possível recorrência quando serviço,
   fechamento anterior, sintoma e resolução sustentam a hipótese. Duplicidade,
   nova demanda e incerteza são classificações separadas. Reabertura da mesma
   O.S. não é afirmada sem log de eventos.
8. Calcular contagens e candidatos no backend. Categoria de assunto é uma
   heurística pelo nome, visível no relatório.
9. Sanitizar `mensagem` e `mensagem_resposta` e enviá-las à conexão/modelo/esforço
   persistidos. Texto IXC é dado não confiável, nunca instrução. A IA recebe os
   IDs reais necessários para consulta e separa fato, hipótese e lacuna.
10. Persistir estado, progresso, agregados, referências, relatório, consumo de IA
   e erro seguro. Mensagens integrais originais não são persistidas.
11. Após cada resposta válida, salvar o checkpoint. **Continuar** reutiliza a
   coleta salva e as respostas/lotes concluídos; só uma falha anterior à
   persistência da coleta exige nova leitura IXC.

Chamadas IXC passam por `ConnectionsService.execute` e Provider Registry. A IA
nunca escolhe conexão, tabela, filtros ou status. O estado de job vive no banco e
broker compartilhado, não na memória do processo.

## Semântica dos dados

- Uma O.S. entra na atividade do mês se abertura, fechamento, alteração ou agenda
  tiver marco no intervalo. A situação atual é capturada no instante da coleta;
  isso não reconstrói o status histórico no último dia do mês.
- A linha de `su_oss_chamado` inclui `mensagem` e `mensagem_resposta`; ambas são
  lidas, sanitizadas, analisadas e exportadas. Elas são o texto atual do registro,
  não a lista completa de interações da aba Mensagens.
- `lifecycle_timeline` ordena os campos de data existentes na própria linha.
  Não é um log de eventos: não contém status anterior/novo, usuário da mudança,
  motivo, reabertura confirmada ou sequência de comentários.
- O.S. anterior a cancelamento é candidata por mesmo cliente e fechamento na
  janela configurada; isso não prova causa. Retorno após fechamento é candidato
  pelo mesmo contrato/acesso em até 7/15/30 dias, mesmo quando o assunto muda;
  sintoma e solução são comparados pela IA, e a candidata não é reincidência
  confirmada. Histórico sem vínculo de serviço suficiente permanece incerto.
- Uma O.S. de cancelamento ainda sem `data_fechamento` pode aparecer como pedido
  em andamento; ela não recebe data de cancelamento efetivado nem janela de
  atendimentos anteriores baseada em abertura/atualização.
- `cliente_contrato` fornece snapshot atual do nome do plano, status,
  `status_internet` e ativação para clientes identificados. Não fornece, nesta coleta, contrato histórico,
  solicitação/efetivação de cancelamento nem motivo declarado.
- Quando selecionada por perfil com `isp.support-analysis.finance`, a coleta lê
  `fn_areceber` apenas para clientes com O.S. de cancelamento: vencimento,
  `pagamento_data`, valor, saldo aberto, status e liberação. A leitura cobre a
  janela configurada e os títulos atualmente em aberto. Não inclui dados
  bancários, documento, linha digitável nem observações do título. O valor do
  título quitado não substitui o extrato de baixas nem prova o motivo da saída.
- O IXC apresenta uma linha do tempo da O.S. no painel, com eventos, mudanças de
  status, responsáveis, data/hora e mensagens. A collection/API entregue para
  esta integração documenta a linha atual de `su_oss_chamado`, mas não informa
  a rota/tabela de leitura dessa linha do tempo. Até localizar o contrato de
  leitura, status históricos e comentários completos ficam marcados como
  indisponíveis nesta coleta — não como inexistentes no IXC.
- O IXC também mantém cadastros de diagnóstico e diagnóstico detalhado. A
  collection fornecida inclui IDs de diagnóstico na O.S., mas não identifica a
  rota/tabela da descrição e dos vínculos do catálogo. Causa confirmada não é
  inferida apenas do ID ou do texto livre.
- Incidentes de rede e vínculo físico permanecem fora das fontes documentadas
  para esta coleta; não são inferidos de texto ou do ID da conexão IXC.
- O JSON v2.3 preserva IDs reais de cliente, O.S., assunto, contrato-kit e acesso
  para consulta direta no IXC. Campos `*_ref` de cliente/serviço contêm os IDs
  exatos ou a composição `connection_id:id`; não substituem nem ocultam o campo
  original. Mensagens passam por remoção automática de
  documentos, telefones, e-mails e credenciais reconhecidos.
- Dezembro/2026 pode estar parcial; uma nova versão do mês mantém o histórico de
  execuções anterior.

As fontes do IXC confirmam a existência da linha do tempo e do cadastro de
diagnósticos no produto. Elas ainda não documentam a API de leitura que o
relatório precisa consumir. Referências oficiais: [Linha do Tempo da O.S.](https://wiki-erp.ixcsoft.com.br/documentacao/menu-sistema/suporte/ordens-de-servicos/linha-do-tempo-os.html)
e [diagnóstico na finalização](https://wiki-erp.ixcsoft.com.br/documentacao/guias-tutoriais/estoque-e-ordem-de-servico/utilizacao-de-diagnostico-na-finalizacao-da-ordem-de-servico.html).

O dicionário por campo está em
[`ixc-monthly-support-report-data-dictionary.md`](ixc-monthly-support-report-data-dictionary.md).
O exemplo v2.3 com IDs operacionais demonstrativos está em
[`../examples/isp-support-analysis-v2.3.example.json`](../examples/isp-support-analysis-v2.3.example.json).

## Slices e progresso

| Slice | Conteúdo | Evidência | Estado |
|---|---|---|---|
| S0 — Recuperação do contrato | Collections IXC, fronteira entre O.S. e `su_ticket`, segurança e lacunas | Este contrato e record da mudança | concluído |
| S1 — Implementação local | Fila persistente, leitura paginada, snapshots limitados, análise, tela e exportações | Builds e testes automatizados registrados no CHANGELOG | concluído neste checkout |
| S2 — Leitura IXC e IA reais | Conferir filtros, totais por assunto, mensagens e custo em uma execução na instalação | Log de integração e amostra revisada | aguardando execução real |

**Estado geral: `in-progress`.** S1 não afirma que a integração ao IXC/IA real
foi validada. Para encerrar S2 é necessário gerar um mês na instalação e
reconciliar totais e amostras com o IXC.

## Critérios de aceite

- A coleta lista assuntos primeiro, percorre todos os campos temporais
  documentados e inclui status atual não finalizado.
- Paginação, filtros, deduplicação, contagens e exclusões são validados; erro de
  coleta não aparece como sucesso completo.
- O.S. de outubro fechada em novembro entra no relatório de novembro; O.S. aberta
  em novembro permanece identificável no snapshot de dezembro, se ainda aberta.
- Mensagem e resposta registradas na linha da O.S. chegam à IA após sanitização.
- Candidatos a recorrência, reabertura e cancelamento têm regra e limite claros;
  causalidade só é afirmada quando registrada.
- O JSON distingue dados disponíveis e indisponíveis e mantém os IDs IXC reais
  para reconciliação; o histórico por cliente fica separado e fora da contagem
  principal do assunto.
- `Continuar` preserva coleta e checkpoints já salvos; trocar modelo/esforço
  reanalisa apenas com confirmação.
- O relatório não altera o IXC e não amplia a consulta limitada de `su_ticket`.
