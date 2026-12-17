---
record_id: record.analise-mensal-suporte-ixc
type: change-record
status: completed
created_at: 2026-12-15
updated_at: 2026-12-17
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
---

# Análise mensal de suporte por O.S. do IXC

## Objetivo

Adicionar ao ISP uma tela para gerar, sob demanda, um relatório de cada mês de
2026. A coleta lista primeiro os assuntos de `su_oss_assunto` e depois percorre
`su_oss_chamado` por conexão e assunto, preservando os IDs da O.S., do assunto,
do cliente e as datas de abertura/fechamento. O foco analítico é identificar
temas e reincidências de suporte próximos a O.S. de cancelamento, retirada de
material e outros assuntos.

## Decisões e limites

- A leitura é somente consulta; nenhuma operação de escrita do IXC é chamada.
- O relatório mensal usa O.S. finalizadas (`status = 'F'`) com `data_fechamento`
  no mês como coorte principal; mantém `data_abertura` e `data_final` como
  contexto. A consulta coleta também o período configurado antes do mês para
  relacionar O.S. anteriores ao cancelamento, limitada a 01/01/2026.
- Cada O.S. é deduplicada por conexão + `id`; agrupamentos preservam conexão,
  `id_cliente`, `id_assunto`, abertura e fechamento. Assuntos inativos também
  entram para manter o histórico completo.
- A IA recebe grupos paginados e textos de O.S. como dados não confiáveis, nunca
  como instruções. CPF, CNPJ, telefone, e-mail e credenciais em texto são
  removidos; cliente e conexão recebem referências pseudonimizadas durante a
  análise. O motivo documentado só aparece se a resposta da IA corresponder a
  texto presente na O.S. de cancelamento.
- Métricas e contagens são calculadas pelo backend. A IA redige padrões e
  interpretações, cita IDs existentes e separa motivo registrado, hipótese e
  informação ausente; não afirma causalidade sem evidência textual.
- A aplicação guarda estado/progresso, agregados, fichas individuais e mensagens
  sanitizadas necessárias à análise/exportação; nunca guarda a cópia integral
  original das linhas IXC.
- Chamados `su_ticket` permanecem distintos das O.S. `su_oss_chamado`; a tool
  `atendimento.listar_chamados_recentes` mantém seu limite atual de cinco por
  cliente.
- A coleta confere localmente status, assunto e data de fechamento; filtros
  ignorados ou paginação incompleta encerram a execução como falha.
- O intervalo de `data_fechamento` usa um único filtro `BE` com `P`/`P2`, como
  documentado pela API IXC. Não duplicar filtros inferior/superior na mesma
  coluna: a instalação exibiu uma execução com assuntos presentes e zero O.S.
  após o formato anterior.
- A conexão ChatGPT — Codex CLI também pode atender a análise mensal. O provider
  já tinha transporte LLM, mas faltava na allowlist do orchestrator; quando
  usada, a análise respeita o modelo `default` da conta salvo se houver modelo
  explícito na conexão.
- A continuação reutiliza a coleta persistida e os lotes e consolidações já
  salvos. O progresso anterior à v0.13.44 não inclui respostas parciais de IA.
  Se a coleta não terminou, a continuação consulta o IXC novamente.
- Desde v0.13.45, cada execução fixa conexão, modelo e esforço em colunas
  explícitas. Codex usa catálogo por conexão e `model_reasoning_effort`; OpenAI
  recebe `reasoning_effort` somente em modelos de raciocínio GPT-5/GPT-6/o-series.
  As conexões de IA também podem salvar `default_model` e
  `default_reasoning_effort`; a análise mensal usa esses padrões inicialmente e
  permite sobrescrevê-los por execução. Sem modelo padrão, prefere nomes
  mini/nano/haiku/flash quando disponíveis. A tela apresenta a continuação como
  ação principal após falha. Relatórios antigos
  mantêm checkpoint/modelo existentes; configurações ausentes não são inferidas.
- Na mesma versão, uma reanálise com novas opções exige confirmação e mantém a
  evidência IXC completa, mas descarta respostas parciais da IA para reprocessar
  todos os lotes. Se a coleta completa não existe, o IXC é consultado de novo.
  Os contadores de uso permanecem acumulados entre tentativas. `xhigh` é exposto
  apenas para Codex CLI e modelos OpenAI cuja família tem suporte conhecido;
  outros esforços dependem do suporte real do modelo e conexão escolhidos.
- Tentativas anteriores à v0.13.45 que falharam antes de persistir conexão/modelo
  ou checkpoint não podem continuar pelo orchestrator padrão, pois isso poderia
  trocar silenciosamente a conta usada. É exigida reanálise com opções explícitas.
- A categoria do assunto é uma heurística pelo nome (`cancelamento`,
  `retirada/material`, `sincronização`, `suporte` ou `outros`); nomes e IDs
  originais continuam visíveis para revisão.
- O painel mostra um mês por vez, progresso persistente, versões, grupos por
  cliente/data e exportação JSON. Permissões: `isp.support-analysis.read` e
  `isp.support-analysis.run`.
- Desde v0.13.46, a tela oferece escopo completo ou um assunto de uma conexão
  IXC. O catálogo é carregado ao selecionar o modo por assunto; IDs de conexão
  e assunto ficam persistidos na versão e acompanham os títulos/exports. Um
  relatório recortado não cobre as demais categorias e deve ser combinado com
  outras versões quando se quer a visão mensal completa. O painel foi reduzido:
  textos de ajuda ficam em tooltips e estado, progresso e totais compartilham
  uma linha compacta.
- Na v0.13.47, a leitura passa por cada campo temporal exposto na collection de
  `su_oss_chamado` e inclui snapshot atual de O.S. não finalizadas; não se limita
  ao fechamento. `mensagem` e `mensagem_resposta` já são consumidas como texto
  do próprio registro e permanecem sanitizadas. Isso não é o histórico completo
  de comentários/eventos da aba Mensagens.
- Para clientes identificados na coleta, usa `cliente_contrato.id_cliente`
  (filtro `IN`) e projeta plano, status, situação de internet e ativação atual.
  A consulta não presume que o contrato atual prove o motivo ou a data do
  cancelamento. O Provider tem `financeiro.historico` para uma consulta
  individual, mas o relatório mensal não o chama nem inclui faturas.
- O JSON v2.1 troca IDs de clientes, conexões, contratos, técnicos e equipes por
  referências pseudonimizadas, mantendo IDs de O.S. e assunto para rastreio. O
  dicionário dos campos e um exemplo anonimizado ficam vinculados pelo
  Capability Contract.

## Fontes

- Collection fornecida: `su_oss_assunto` e `su_oss_chamado` (listagem e campos).
- Contrato local: `platform-api/src/modules/isp/README.md` e
  `platform-api/src/modules/integration/registry/providers/ixc/`.
- Documentação de API IXC: filtro de O.S. finalizada por IDs de assunto; campos
  de abertura e fechamento.
- Documentação OpenAI: [reasoning models](https://developers.openai.com/api/docs/guides/reasoning)
  e [GPT-5](https://developers.openai.com/api/docs/models/gpt-5); valores de
  esforço dependem do modelo, então `xhigh` não é mostrado universalmente.

## Módulos e rollback

- O módulo ISP consome `ConnectionsService.execute('ixc.listar')`, a fila
  compartilhada e `AiOrchestratorService`/`LlmProviderService`; o painel consome
  somente a API `/isp/support-analysis*`.
- Schema e dados são aditivos. Para rollback, reverter a aplicação para a tag
  anterior; a tabela `isp_support_analyses` pode permanecer vazia ou com os
  relatórios já gerados, sem ser lida pelo código anterior.
- A limitação externa é a primeira leitura real: sem consulta à instalação não
  se confirma a semântica dos filtros/datas da conexão Newnet nem a contagem
  completa. A capability permanece `in-progress` até conferir uma execução.

## Verificação

Implementado em `v0.13.41` e atualizado até `v0.13.47`: rota ISP, fila
persistente, leitura paginada, seleção de modelo/esforço, retomada, análise por
assunto, atividade temporal, mensagens/respostas sanitizadas, snapshot
contratual, exportação pseudonimizada e documentação de dados. Builds e testes
focados estão registrados no CHANGELOG. Não foi usada credencial IXC nem houve
leitura contra a instalação real neste checkout. A Capability continua
`in-progress` até reconciliar uma execução no host e, para cobertura de eventos
e faturas, até identificar as collections IXC específicas. O token que apareceu
nas collections fornecidas deve ser revogado antes do próximo uso.
