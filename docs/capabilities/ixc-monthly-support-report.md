---
schema: prompt-framework/v1
id: ia-studio.capability.ixc-monthly-support-report
kind: capability
version: 1.0.0
status: in-progress
title: Relatório mensal de suporte por O.S. do IXC
policy_refs:
  - workflow.capability-contract@1.0.0
  - workflow.architecture-baseline@1.0.0
baseline_ref: docs/architecture-baseline.md
owners: [robson]
reviewers: [robson]
reviewed_at: "2026-12-16"
change_reason: Persistir lotes e consolidações para continuar análises interrompidas.
---

# Capability Contract — relatório mensal de suporte por O.S. do IXC

## Objetivo e fronteira

Gerar sob demanda um relatório para um mês de 2026, consultando todos os
assuntos configurados em cada conexão IXC ativa e as O.S. finalizadas no mês.
O relatório deve ajudar a identificar padrões de suporte, cancelamentos,
retirada de material e sincronização, além de recorrência de O.S. anteriores
ao cancelamento.

Esta capability lê `su_oss_assunto` e `su_oss_chamado`. Ela não substitui nem
amplia `ixc-ticket-analysis`, que consulta até cinco `su_ticket` recentes por
cliente para o contexto de atendimento. Não grava, fecha, abre ou altera dados
no IXC.

## Atores, entradas e saídas

| Elemento | Definição |
|---|---|
| Ator | Usuário local com `isp.support-analysis.run`; leitura de relatório exige `isp.support-analysis.read`. |
| Entrada | Mês de 2026, janela anterior de 30–180 dias (padrão 90), todas as Connections IXC ativas e uma conexão LLM ativa local (API OpenAI/Anthropic compatível ou ChatGPT — Codex CLI). |
| Fonte de assuntos | `su_oss_assunto`, paginada por conexão, incluindo assuntos inativos para preservar histórico. |
| Fonte de suporte | `su_oss_chamado`, filtrada por `status = 'F'`, `id_assunto` e `data_fechamento`. |
| Saída | Relatório mensal consolidado em Markdown pronto para apresentação, análise individual de cada O.S., contagens por assunto/categoria, fatos e hipóteses separados, cancelamentos, reincidências, linha do tempo por cliente e JSON autossuficiente com evidências textuais sanitizadas. |
| Identidade de evidência | Referência de conexão pseudonimizada + ID da O.S.; agrupamento local preserva `connection_id` + `id_cliente`. |

## Fluxo e segurança

1. Criar execução persistente e enfileirar o job com ID idempotente.
2. Resolver todas as Connections IXC ativas da instalação.
3. Listar todos os assuntos primeiro, percorrendo páginas até a última página incompleta.
4. Para cada combinação de conexão + assunto, consultar O.S. finalizadas no intervalo solicitado e na janela anterior; enviar `data_fechamento` como um único intervalo IXC `BE` com limites `P` e `P2`; deduplicar por conexão + ID.
5. Validar no próprio resultado status, assunto e data de fechamento. Se o IXC ignorar um filtro, não retornar campos de identidade/data ou atingir o limite de páginas, marcar a execução como falha; nunca declarar sucesso para um conjunto possivelmente parcial.
6. Calcular contagens, agrupamentos e relações temporais no backend. Classificar assunto por palavras-chave do nome como heurística visível, não como fato cadastral.
7. Sanitizar texto de O.S., pseudonimizar clientes/conexões e enviar lotes à conexão LLM configurada. Texto histórico é dado não confiável, nunca instrução. A IA deve separar registro, hipótese e ausência de informação; IDs citados são validados contra a coleta. Motivo documentado de cancelamento só é aceito quando corresponde ao texto sanitizado da O.S. candidata.
8. Persistir estado, progresso, agregados, IDs de evidência, relatório, uso/custo de IA e erro seguro. Guardar apenas mensagens sanitizadas necessárias à análise e exportação; nunca persistir a linha original integral do IXC.
9. Após cada resposta válida, salvar a análise do lote ou o resultado da consolidação. A ação de continuar uma execução com falha reutiliza a coleta completa e os resultados salvos. Se a coleta não foi salva, ela é refeita. Execuções antigas sem lotes salvos reiniciam a análise a partir das evidências disponíveis.

Chamadas de leitura passam por `ConnectionsService.execute` e pelo Provider
Registry, mantendo redação/log de integração. A IA não escolhe conexão, tabela,
filtros nem status. O job usa o broker compartilhado; o estado não depende da
memória do processo.

## Dados e categorias

- Coorte principal: `data_fechamento` dentro do mês selecionado.
- Janela de recorrência: fechamento anterior ao cancelamento, dentro do limite
  escolhido e nunca antes de 01/01/2026.
- Datas de abertura, fechamento e `data_final` permanecem separadas; `data_final`
  não substitui o fechamento real.
- IDs de O.S., assunto, cliente, conexão, técnico e setor preservam rastreio e
  agrupamento. Nome do cliente não é enviado à IA. A exportação inclui texto
  sanitizado para análise complementar fora do sistema.
- Categorias heurísticas: cancelamento; retirada/material/equipamento;
  sincronização; suporte; outros assuntos. O nome e o ID IXC continuam disponíveis para
  conferência.
- Dezembro/2026 pode ser parcial até o fim do mês. O mês pode ser gerado de novo
  depois para capturar novos fechamentos; histórico de versões é mantido.

## Slices e progresso

| Slice | Conteúdo | Evidência | Estado |
|---|---|---|---|
| S0 — Recovery e contrato | Collections e contrato API, fronteiras de `su_ticket`/O.S., dados e segurança | Este contrato + record de mudança | concluído |
| S1 — Implementação local | Schema aditivo, fila/worker, leitura paginada, análise LLM, rota/permissão/tela/exportação e documentação | `prisma generate`, builds API/painel e diff limpo | concluído neste checkout |
| S2 — Leitura IXC e IA reais | Gerar um mês com conexões ativas e conferir filtros, completude, custos e amostras sem expor dados | Log de integração e relatório em instalação | pendente de execução na instalação |

**Estado geral: `in-progress`.** A entrega estrutural local não afirma a
validação de integração real. A capability só poderá ser marcada como concluída
depois de S2, conferindo contagens por assunto/conexão e amostras de IDs/datas.

## Critérios de aceite

- A coleta lista os assuntos antes de percorrer O.S., para todas as Connections
  IXC ativas, uma por assunto e de forma paginada.
- Só O.S. finalizadas entram na coorte; a faixa é definida por `data_fechamento`.
- O período de `data_fechamento` usa o operador IXC `BE` (`P`/`P2`), com limite superior inclusivo no último segundo do dia final.
- Nenhuma falha de paginação ou filtro é apresentada como sucesso completo.
- Agrupamentos preservam conexão, IDs de cliente/assunto/O.S. e datas.
- Cada O.S. recebe uma síntese individual de problema, ação, desfecho, fatos e
  hipóteses; ausências ficam explícitas. O Markdown reúne o resumo executivo,
  os totais, cancelamentos, reincidências e linha do tempo para apresentação; o
  JSON complementar contém as mensagens sanitizadas para análise aprofundada.
- Motivo documentado, hipótese e ausência ficam distinguidos; recorrência não é
  tratada como causalidade.
- A IA não recebe nome/documento/telefone/e-mail como campos projetados; o texto
  é sanitizado e tratado como conteúdo não confiável.
- A capability não altera o IXC e não muda o limite da leitura de `su_ticket`.
- O estado do relatório sobrevive à reinicialização da API/worker e oferece
  progresso, falha explícita, histórico e exportação.
- Uma execução com falha pode ser continuada com a permissão de geração. Lotes e
  consolidações já salvos não são enviados novamente à IA.
