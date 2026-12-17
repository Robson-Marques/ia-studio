---
schema: prompt-framework/v1
id: ia-studio.capability.ixc-monthly-support-report
kind: capability
version: 1.1.0
status: in-progress
title: Relatório mensal de suporte por O.S. do IXC
policy_refs:
  - workflow.capability-contract@1.0.0
  - workflow.architecture-baseline@1.0.0
baseline_ref: docs/architecture-baseline.md
owners: [robson]
reviewers: [robson]
reviewed_at: "2026-12-17"
change_reason: Coletar marcos, mensagens/respostas e snapshot contratual com exportação pseudonimizada.
---

# Capability Contract — relatório mensal de suporte por O.S. do IXC

## Objetivo e fronteira

Gerar, sob demanda, uma análise de um mês de 2026. O fluxo lista primeiro os
assuntos de cada conexão IXC escolhida e depois consulta as O.S. por assunto,
incluindo registros abertos, finalizados ou com outro marco no período. O
relatório organiza evidências por cliente pseudonimizado, assunto e O.S. para
apresentação e revisão gerencial.

O relatório lê `su_oss_assunto`, `su_oss_chamado` e um snapshot atual de
`cliente_contrato` para os clientes encontrados na coleta. Ele não grava no IXC
e não substitui `ixc-ticket-analysis`,
que consulta até cinco `su_ticket` recentes por cliente.

## Atores, entradas e saídas

| Elemento | Definição |
|---|---|
| Ator | Usuário local com `isp.support-analysis.run`; leitura exige `isp.support-analysis.read`. |
| Entrada | Mês de 2026, janela anterior de 60–180 dias (padrão 90), todas as conexões IXC ativas ou uma conexão + assunto, e conexão/modelo/esforço de IA persistidos na execução. |
| Fonte de assuntos | `su_oss_assunto`, paginada por conexão, incluindo assuntos inativos para preservar histórico. |
| Fonte de suporte | `su_oss_chamado`, consultada por `id_assunto` e por cada campo de data conhecido, além do snapshot atual de status não finalizado. |
| Fonte contratual | `cliente_contrato`, para clientes identificados na coleta; consulta por lotes de `id_cliente IN (...)`. |
| Saída | Relatório Markdown e JSON v2.1 com totais por assunto, mensagens/respostas sanitizadas, marcos temporais, status atual, análise individual, candidatos a recorrência/cancelamento e lacunas explícitas. |
| Identidade de evidência | IDs da O.S. e assunto preservados; cliente, conexão, contrato e colaborador pseudonimizados na exportação. |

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
6. Calcular contagens e candidatos no backend. Categoria de assunto é uma
   heurística pelo nome, visível no relatório.
7. Sanitizar `mensagem` e `mensagem_resposta` e enviá-las à conexão/modelo/esforço
   persistidos. Texto IXC é dado não confiável, nunca instrução. Cliente e conexão
   são pseudonimizados; a IA separa fato, hipótese e lacuna e não inventa motivo
   de cancelamento.
8. Persistir estado, progresso, agregados, referências, relatório, consumo de IA
   e erro seguro. Mensagens integrais originais não são persistidas.
9. Após cada resposta válida, salvar o checkpoint. **Continuar** reutiliza a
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
  por cliente + assunto em até 7/15/30 dias, não reincidência confirmada.
- Uma O.S. de cancelamento ainda sem `data_fechamento` pode aparecer como pedido
  em andamento; ela não recebe data de cancelamento efetivado nem janela de
  atendimentos anteriores baseada em abertura/atualização.
- `cliente_contrato` fornece snapshot atual do nome do plano, status,
  `status_internet` e ativação para clientes identificados. Não fornece, nesta coleta, contrato histórico,
  solicitação/efetivação de cancelamento nem motivo declarado.
- Faturas de `fn_areceber`, datas de pagamento/suspensão, eventos de status,
  histórico de mensagens, catálogo de diagnóstico, incidentes e vínculo físico
  não fazem parte da origem confirmada deste relatório. Permanecem ausências
  explícitas; nenhuma delas é inferida a partir de texto ou status atual.
- Identificadores de O.S. e assunto são mantidos para auditoria. IDs de cliente,
  contrato e conexão são substituídos por referências pseudonimizadas na
  exportação; documentos, telefone, e-mail e credenciais reconhecidos são
  removidos dos textos.
- Dezembro/2026 pode estar parcial; uma nova versão do mês mantém o histórico de
  execuções anterior.

O dicionário por campo está em
[`ixc-monthly-support-report-data-dictionary.md`](ixc-monthly-support-report-data-dictionary.md).
O exemplo anonimizado v2.1 está em
[`../examples/isp-support-analysis-v2.1.example.json`](../examples/isp-support-analysis-v2.1.example.json).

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
- O JSON distingue dados disponíveis e indisponíveis e mantém rastreabilidade por
  O.S./assunto sem expor IDs pessoais de cliente/conexão.
- `Continuar` preserva coleta e checkpoints já salvos; trocar modelo/esforço
  reanalisa apenas com confirmação.
- O relatório não altera o IXC e não amplia a consulta limitada de `su_ticket`.
