---
schema: prompt-framework/v1
id: ia-studio.capability.ixc-monthly-support-report
kind: capability
version: 5.0.0
status: in-progress
title: Coleta mensal de suporte por O.S. do IXC
policy_refs:
  - workflow.capability-contract@1.0.0
  - workflow.architecture-baseline@1.0.0
baseline_ref: docs/architecture-baseline.md
owners: [robson]
reviewers: [robson]
reviewed_at: "2026-12-22"
change_reason: Coleta principal por fechamento finalizado; histórico técnico por 30 dias; financeiro restrito a cancelamento/retirada e títulos em aberto; retomar execuções sem atualização.
---

# Capability Contract — coleta mensal de suporte por O.S. do IXC

## Objetivo e fronteira

Coletar registros verificáveis do IXC para análise posterior. O JSON v5 preserva
os campos originais e IDs reais, separa O.S. principais, histórico técnico,
eventos relacionados de cancelamento/retirada e quadro financeiro. A coleta é
somente leitura e não inventa causa, reincidência ou conclusão gerencial.

O painel seleciona mês e ano, todos os assuntos ou um assunto, conexão/modelo/
esforço da análise opcional, permite acompanhar, continuar ou excluir execuções
e baixar os artefatos. Execuções ativas sem atualização por 10 minutos podem ser
retomadas pela própria análise, reutilizando a coleta e os clientes financeiros
salvos. O JSON de evidências não é alterado pela etapa Markdown separada.

## Atores, entradas e saída

| Elemento | Definição |
|---|---|
| Ator | Usuário local com isp.support-analysis.run; leitura exige isp.support-analysis.read; financeiro exige isp.support-analysis.finance; exclusão exige isp.support-analysis.manage. |
| Entrada | Mês e ano; todos os assuntos ou um assunto de uma conexão IXC. O histórico técnico usa automaticamente 30 dias antes de cada O.S. principal; esse prazo não é um controle selecionável. A barra preserva os seletores de conexão, modelo e esforço da etapa de IA separada. |
| Catálogo | su_oss_assunto lista os nomes/IDs antes da leitura das O.S.; um escopo por assunto restringe somente a seção principal. |
| Fonte principal | su_oss_chamado com status F e data_fechamento válida no período civil selecionado [início inclusivo, fim exclusivo] em America/Sao_Paulo. |
| Histórico | Todos os assuntos do mesmo id_cliente, desde 30 dias antes da abertura da O.S. principal até o fechamento dela; inclui O.S. aberta durante sua execução. |
| Financeiro | cliente_contrato e fn_areceber somente para clientes com O.S. principal de assunto Cancelamento ou Retirada de material e somente quando a permissão financeira existe. |
| Saída | JSON v5 com campos e cobertura separados; Markdown opcional da análise permanece um arquivo separado. |
| Identidade | IDs IXC reais da conexão, O.S., cliente, contrato, login, assunto, técnico, atendente e título. Nenhum pseudônimo é gerado. |

## Fluxo e segurança

1. Criar execução persistente com mês, ano e escopo. O backend aplica a janela técnica fixa de 30 dias sem solicitar esse valor pela interface.
2. Resolver as conexões IXC, carregar o catálogo de assuntos e confirmar os
   filtros antes de consultar as O.S.
3. Consultar as O.S. pelo assunto selecionado (ou por todos os assuntos),
   status F e data_fechamento no mês. data_abertura, ultima_atualizacao,
   agendamento e execução nunca substituem data_fechamento. Uma O.S. sem
   fechamento válido ou com outro status não entra.
4. Validar os campos de filtro que o IXC retornou e toda paginação. Deduplicar
   por conexão IXC + id da O.S. A consulta registra linhas retornadas,
   exportadas, descartadas e duplicadas; filtro ignorado, limite ou repetição
   sem avanço impede marcar cobertura completa.
5. Preservar os campos originais e os IDs da O.S. Cada objeto diferencia campo
   presente, vazio ou não retornado. Textos mantêm os detalhes técnicos, com
   remoção de senhas e credenciais.
6. Para cada O.S. principal com id_cliente e data_abertura disponíveis, consultar
   todas as O.S. do cliente em todos os assuntos desde 30 dias antes da abertura
   até data_fechamento da principal. Incluir registros abertos durante a execução
   da principal. Guardar os registros históricos únicos uma vez e cada vínculo
   com O.S. principal em separado. O histórico não aumenta os totais mensais.
7. Para clientes com O.S. principal de Cancelamento ou Retirada de material,
   procurar O.S. complementares desses mesmos assuntos pelo catálogo completo.
   Manter os registros separados e expor ligações por cliente, contrato e login;
   ausência de campos não confirma que sejam o mesmo contrato ou equipamento.
8. Preservar a coleta estrutural do id_cliente = 2 e os campos de POP,
   estrutura e equipamento disponíveis, sem eliminar os registros dessa conta.
9. Se a permissão isp.support-analysis.finance existir e houver O.S. principal
   de assunto Cancelamento ou Retirada de material, consultar cliente_contrato
   e fn_areceber para cada conexão + cliente. O transporte agrupa até oito IDs
   por chamada IXC com `IN`, pagina os resultados e reparte cada linha pelo ID
   real do cliente antes de persistir a evidência individual. O histórico
   técnico e outros assuntos não acionam consulta financeira. A retirada e o
   cancelamento de um cliente não causam consulta duplicada.
10. A consulta de fn_areceber usa somente títulos em aberto conforme a regra
    local existente: liberado = S, status diferente de C e status diferente de R.
    Não limita por data; títulos vencidos e a vencer são preservados e separados
    por data_vencimento. Título pago, baixado ou cancelado não é paginado para
    esta seleção. Título sem vencimento fica contado em grupo próprio, sem ser
    tratado como vencido ou a vencer. Consulta sem resultados é diferente de não
    consultada ou falha.
11. Validar cliente, IDs, deduplicação, datas, totais e limites antes de concluir.
    Falha de fonte, catálogo incompleto, paginação incompleta, campo ausente ou
    filtro ignorado aparece explicitamente no JSON.
12. Salvar checkpoint de coleta e financeiro para retomar de forma segura. A
    busca complementar publica progresso por página/conexão. Um
    checkpoint antigo incompatível não é reutilizado para afirmar cobertura.
    Se uma execução enfileirada/em andamento ficar 10 minutos sem atualizar
    `updated_at`, a interface oferece retomada; a API confirma a inatividade de
    forma atômica, preserva os dados salvos e recoloca a mesma análise na fila.
    Durante a execução, a tela consulta o resumo leve; a evidência completa só
    é solicitada para exportação, sem transferir o JSON inteiro em cada
    atualização de progresso.
13. A etapa opcional de IA usa os campos operacionais necessários e permanece
    separada do JSON. O JSON continua sendo a coleta original do IXC. A análise
    agrupa até 60 mil caracteres por chamada e consolida até oito resumos por
    chamada. O progresso salva o lote/grupo em andamento antes de aguardar o
    provedor e o checkpoint guarda os limites de agrupamento; um checkpoint com
    limites antigos é descartado, mas a coleta IXC salva continua disponível.
    A conexão Codex encerra o grupo de processos e devolve erro quando vence o
    timeout, permitindo que a execução marque falha e preserve o checkpoint.

Credenciais do IXC permanecem no Secrets Manager. Chamadas passam pelo
ConnectionsService e pelo Provider Registry; nenhuma escrita é enviada ao IXC.

## Semântica e cobertura

- Datas civis usam America/Sao_Paulo. Para cada mês, o intervalo é
  [dia 1 00:00 inclusivo, dia 1 do próximo mês exclusivo].
- O universo principal contém somente status F com data_fechamento dentro do
  período. Uma OS aberta antes e fechada no mês entra; uma OS aberta ainda não
  fechada não entra. Uma OS fechada fora do mês não entra por atualização.
- A contagem principal é reconciliável com IDs únicos exportados. Linhas
  consultadas, status descartados, duplicações, registros exportados e erros
  são apresentados por fonte.
- O histórico inclui O.S. de todos os assuntos do mesmo cliente entre 30 dias
  antes da abertura e o fechamento da O.S. principal. O.S. durante a execução
  são marcadas à parte; não se consulta período posterior ao fechamento para
  esse vínculo. Contrato e login ficam como IDs de comparação; não há inferência
  automática de reincidência.
- A busca complementar de cancelamento/retirada ocorre somente para clientes
  que têm uma O.S. principal desses assuntos no período. A busca preserva
  eventos relacionados sem misturar esses registros no total principal.
- O financeiro só é acionado por O.S. principal cujo nome de assunto do catálogo
  identifica cancelamento ou retirada de material. Ele não é acionado por O.S.
  histórica nem por texto de assunto técnico/administrativo.
- Títulos abertos são selecionados sem limite temporal, deduplicados por conexão
  IXC + id do título e associados a clientes/contratos sem presumir vínculos.
  Saldos e quantidades de vencidos, a vencer/no vencimento e sem data são
  exibidos separadamente. A situação é snapshot do instante da coleta; não
  reconstrói saldo histórico na data da O.S.
- A coleta mantém campos e textos da origem, com credenciais removidas.
  Campo não retornado, campo vazio, consulta sem linhas e consulta indisponível
  são estados diferentes. O catálogo de diagnóstico e a trilha integral de
  mensagens/status só podem ser afirmados se uma fonte de leitura autorizada
  estiver disponível.
- O cadastro de estrutura id_cliente = 2 continua nos dados. Campos de POP,
  equipamento e estrutura não são usados para inventar uma classificação.
- Não são calculadas causas, reincidência, duplicidade, continuidade,
  reabertura ou conclusão gerencial. A finalidade do JSON é permitir análise
  externa dos dados originais.
- O mês ainda em curso tem periodo_completo false até o fim da janela mensal.
  A paginação concluída é necessária para marcar cobertura completa.
- Não gerar PDF. Execuções antigas permanecem identificadas pelo schema de
  origem e não são promovidas silenciosamente a JSON v5.

## Documentos associados

- Dicionário de campos: ixc-monthly-support-report-data-dictionary.md.
- Exemplo vigente: ../examples/isp-support-analysis-v5.example.json.
- Records: ../architecture/records/2026-12-20-coleta-os-fechadas-financeiro-seletivo.md,
  ../architecture/records/2026-12-20-cancelar-analise-suporte-ativa.md e registros
  anteriores listados no RMME.
