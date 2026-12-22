---
schema: prompt-framework/v1
id: ia-studio.module.isp
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-22
---

# Módulo ISP

## Responsabilidade e limite

Implementa a vertical de provedores: tools ISP, incidentes, configuração de O.S.,
projeções do IXC e coleta mensal de suporte. Dados de negócio continuam no ERP;
o módulo não move regras ISP para core. A coleta mensal é somente leitura.

## Entradas e saídas

- Entradas: pedidos do agente, painel administrativo e conexões IXC resolvidas
  pelo Provider Registry.
- Saídas: projeções e operações permitidas do ISP, estado local de incidentes,
  coleta mensal de evidências IXC em JSON e relatório Markdown opcional da IA.

## Dependências e consumidores

- integration: conexões, Provider Registry e segredos.
- ai: consumidor das tools ISP pela Nete e relatório mensal opcional; modelo,
  conexão e esforço ficam explícitos na execução.
- Consumidores: agente Nete e painel administrativo.

## Contratos, invariantes e dados

- Contrato detalhado: README ISP e Capability Contract da coleta mensal.
- O coletor lê su_oss_assunto e su_oss_chamado sem alterar o ERP. O principal
  exige status F e data_fechamento válida no mês/ano selecionado. Outros campos
  temporais não substituem fechamento.
- Cada O.S. principal consulta O.S. de todos os assuntos do mesmo cliente em
  janela fixa de 30 dias antes da abertura até o fechamento da principal.
  Histórico fica separado, deduplicado por conexão IXC + ID da O.S. e vinculado
  por IDs; não há classificação automática de reincidência.
- O cadastro estrutural id_cliente = 2 e campos de estrutura/POP/equipamento
  são preservados. O JSON v5 registra filtros, campos originais, cobertura,
  descartes, deduplicação, catálogos, vínculos e limitações.
- Consulta complementar de OS de cancelamento/retirada ocorre para clientes com
  O.S. principal de um desses assuntos. A consulta financeira, autorizada pela
  permissão isp.support-analysis.finance, é acionada apenas por essas O.S.
  principais; assunto técnico, administrativo ou histórico não a aciona.
- A API e a UI detectam execuções sem atualização por 10 minutos. A retomada
  compara `updated_at` de forma atômica e reaproveita a evidência e os clientes
  financeiros já persistidos, sem apagar o relatório ou iniciar outra coleta.
- A etapa financeira usa `id_cliente IN (...)` em lotes de até oito clientes por
  conexão; `cliente_contrato` e `fn_areceber` são paginadas por lote e repartidas
  por ID real do cliente antes de salvar. As consultas mantêm filtros, whitelist,
  validação e estado por cliente.
- A interface acompanha execuções pelo resumo leve da lista. A evidência
  completa só é carregada para download, sem transferi-la em cada polling.
- A etapa de IA agrupa até 60 mil caracteres por chamada e até oito resumos
  por chamada de consolidação. Persiste o lote/grupo em andamento antes de
  chamar o provedor e usa checkpoint versionado com limites de agrupamento.
- fn_areceber conserva a regra de títulos abertos (liberado = S, status != C,
  status != R), sem limite de data. Os títulos são deduplicados por conexão +
  ID e separados em vencidos, a vencer/no vencimento e sem data. Contratos,
  títulos e vínculos mantêm IDs reais; a consulta representa snapshot atual.
- A etapa de IA/Markdown continua separada do JSON e não recebe o quadro
  financeiro. O modelo, conexão e esforço selecionados ficam registrados.
  Coleta incompleta, falha ou não acionada tem estado explícito.
- A fonte consultada preserva a mensagem/resposta atual, mas não promete a aba
  integral de interações, catálogo de diagnósticos ou log de transições quando
  essas fontes não estão disponíveis.
- A barra conserva os seletores de mês/ano, escopo, conexão, modelo e esforço;
  o histórico é fixo em 30 dias. Progresso, continuação e lixeira de análises
  ativas/terminais permanecem parte da superfície operacional.


## Arquivos-fonte autoritativos

| Caminho | Responsabilidade | Autoridade |
|---|---|---|
| platform-api/src/modules/isp/isp.module.ts | Composição do ISP | Grafo de providers ativos |
| platform-api/src/modules/isp/README.md | Contrato detalhado do módulo e permissões | Semântica operacional |
| platform-api/src/modules/isp/support-analysis/support-analysis.reader.ts | Consultas paginadas de assunto, O.S., histórico e estrutura | Fronteira da leitura operacional IXC |
| platform-api/src/modules/isp/support-analysis/support-analysis.financial-reader.ts | Contratos e títulos financeiros em aberto em lotes de até oito clientes, com paginação, validação por cliente e whitelist | Fronteira de leitura financeira IXC |
| platform-api/src/modules/isp/support-analysis/support-analysis.financial.ts | O.S. principais de cancelamento/retirada e agrupamento financeiro por cliente | Seleção/vínculos sem inferir causa ou débito |
| platform-api/src/modules/isp/support-analysis/support-analysis.constants.ts | Janela padrão/opções permitidas e campos temporais consultados | Valores compartilhados pela validação e coleta |
| platform-api/src/modules/isp/support-analysis/support-analysis.history.ts | Deduplicação e vínculos históricos por O.S. principal | Regras do histórico, sem interpretação gerencial |
| platform-api/src/modules/isp/support-analysis/support-analysis.helpers.ts | Datas, disponibilidade de campos e métricas de cobertura | Projeção de evidências originais |
| platform-api/src/modules/isp/support-analysis/support-analysis.service.ts | Fila, checkpoint, retomada, cancelamento cooperativo, progresso financeiro por página e persistência | Execução da coleta |
| platform-api/src/modules/isp/support-analysis/support-analysis.ai.ts | Resumo em lotes de até 60 mil caracteres, consolidação de até oito resumos e checkpoint versionado da IA | Relatório Markdown independente do JSON |
| platform-api/src/modules/isp/support-analysis/support-analysis.types.ts | Tipos do contrato interno | Estrutura persistida da coleta |
| platform-api/src/modules/isp/support-analysis/support-analysis.sanitizer.ts | Remoção de credenciais e preservação de texto | Limite de segurança dos campos IXC |
| platform-admin/src/pages/ISP/AnaliseSuporte.jsx | Seleção, progresso e ações da execução | Superfície operacional |
| platform-admin/src/pages/ISP/SupportAnalysisHistory.jsx | Lista responsiva, continuidade, JSON e lixeira para execuções ativas e terminais | Gestão de execuções salvas |
| platform-admin/src/pages/ISP/support-analysis.export.js | Serialização do JSON externo v3/v4/v5, com campos originais, IDs, cobertura e quadro financeiro seletivo | Contrato de exportação |
| docs/capabilities/ixc-monthly-support-report.md | Capability Contract | Escopo, aceite e limites de origem |
| docs/capabilities/ixc-monthly-support-report-data-dictionary.md | Dicionário da coleta v5 | Campos e contagens exportados |

## Verificação e lacunas

Os builds de produção da API NestJS e do painel Vite validam compilação e
empacotamento, não substituem testes nem conferência em uma conexão IXC real.
Esta entrega não executou testes automatizados nem consulta à instalação IXC.
A primeira coleta real precisa confirmar filtros e paginação da API; o JSON
registra limites de catálogo, histórico ou estrutura quando a fonte não responde.
