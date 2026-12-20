---
schema: prompt-framework/v1
id: ia-studio.module.isp
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-19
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

- Contrato detalhado: README ISP.
- O coletor principal lê su_oss_assunto e su_oss_chamado, sem alterar o ERP.
  Quando a permissão `isp.support-analysis.finance` está presente e uma O.S.
  principal/histórica tem gatilho financeiro, o leitor separado consulta
  `cliente_contrato` e `fn_areceber` somente para leitura.
- A consulta principal considera cada campo de data e também o status atual A.
  IDs e os campos originais são preservados; credenciais são removidas.
- Cada O.S. principal consulta todos os assuntos do cliente em janela
  selecionável de 30, 60 ou 90 dias antes da abertura até o fim da data local da
  coleta. O histórico fica separado, deduplicado por conexão IXC + ID da O.S. e
  vinculado sem inferir recorrência.
- O cadastro estrutural id_cliente = 2 é preservado. Ao filtrar um assunto,
  existe uma coleta complementar para manter as O.S. desse cadastro nos demais
  assuntos do período.
- O JSON v4 mantém os dados de suporte do v3 e acrescenta
  `quadro_financeiro_cliente`; os títulos são consultados sem limite temporal,
  agrupados por IDs de contrato e deduplicados por conexão + título. A consulta
  usa uma projeção segura de campos de cliente_contrato/fn_areceber, preserva
  pagamentos/baixas já presentes na linha do título e declara que não há
  reconstrução histórica do saldo por data nem leitura detalhada de cada baixa
  autorizada/documentada. A etapa financeira não envia esses dados à IA interna.
- O JSON v4 é a coleta integral e independente de qualquer análise de IA. A
  execução também pode gerar um relatório Markdown separado; o resultado da IA
  nunca é inserido nem altera o JSON. Não há PDF.
- A barra da análise usa colunas flexíveis para manter os seletores e o botão
  principal na mesma linha em telas largas; em telas estreitas, os controles
  quebram em linhas responsivas. Conexão, modelo e esforço continuam visíveis.
  A conexão e o modelo usados são salvos na execução. A IA trabalha sobre os
  campos operacionais necessários, com credenciais e dados pessoais removidos
  do conteúdo enviado; sua etapa tem checkpoint próprio para continuar após
  falha sem repetir a consulta IXC ou lotes concluídos.
- Cobertura parcial, campos ausentes e falhas são explícitos. A collection
  recebida não documenta a linha integral de interações, transições de status
  nem catálogo de diagnósticos; o código não presume essas fontes.
- O percentual de andamento reserva uma faixa para a leitura financeira e
  avança a cada página de contrato/título. A API do IXC não informa o total de
  páginas, então a fração interna é estimada e exibida com uma casa decimal; o
  detalhe identifica cliente, tabela e página consultada.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade | Autoridade |
|---|---|---|
| platform-api/src/modules/isp/isp.module.ts | Composição do ISP | Grafo de providers ativos |
| platform-api/src/modules/isp/README.md | Contrato detalhado do módulo e permissões | Semântica operacional |
| platform-api/src/modules/isp/support-analysis/support-analysis.reader.ts | Consultas paginadas de assunto, O.S., histórico e estrutura | Fronteira da leitura operacional IXC |
| platform-api/src/modules/isp/support-analysis/support-analysis.financial-reader.ts | Contratos e títulos financeiros em aberto por cliente, consultados em paralelo, com paginação, validação e whitelist | Fronteira de leitura financeira IXC |
| platform-api/src/modules/isp/support-analysis/support-analysis.financial.ts | Gatilhos encontrados nas O.S. e agrupamento por cliente | Seleção/vínculos sem inferir causa ou débito |
| platform-api/src/modules/isp/support-analysis/support-analysis.constants.ts | Janela padrão/opções permitidas e campos temporais consultados | Valores compartilhados pela validação e coleta |
| platform-api/src/modules/isp/support-analysis/support-analysis.history.ts | Deduplicação e vínculos históricos por O.S. principal | Regras do histórico, sem interpretação gerencial |
| platform-api/src/modules/isp/support-analysis/support-analysis.helpers.ts | Datas, disponibilidade de campos e métricas de cobertura | Projeção de evidências originais |
| platform-api/src/modules/isp/support-analysis/support-analysis.service.ts | Fila, checkpoint, retomada, cancelamento cooperativo, progresso financeiro por página e persistência | Execução da coleta |
| platform-api/src/modules/isp/support-analysis/support-analysis.ai.ts | Resumo de evidências por lotes, consolidação e checkpoint da IA | Relatório Markdown independente do JSON |
| platform-api/src/modules/isp/support-analysis/support-analysis.types.ts | Tipos do contrato interno | Estrutura persistida da coleta |
| platform-api/src/modules/isp/support-analysis/support-analysis.sanitizer.ts | Remoção de credenciais e preservação de texto | Limite de segurança dos campos IXC |
| platform-admin/src/pages/ISP/AnaliseSuporte.jsx | Seleção, progresso e ações da execução | Superfície operacional |
| platform-admin/src/pages/ISP/SupportAnalysisHistory.jsx | Lista responsiva, continuidade, JSON e lixeira para execuções ativas e terminais | Gestão de execuções salvas |
| platform-admin/src/pages/ISP/support-analysis.export.js | Serialização do JSON externo v3/v4, com snapshot de pagamentos/baixas e referências de renegociação | Contrato de exportação |
| docs/capabilities/ixc-monthly-support-report.md | Capability Contract | Escopo, aceite e limites de origem |
| docs/capabilities/ixc-monthly-support-report-data-dictionary.md | Dicionário da coleta v4 | Campos e contagens exportados |

## Verificação e lacunas

Os builds de produção da API NestJS e do painel Vite validam compilação e
empacotamento, não substituem testes nem conferência em uma conexão IXC real.
Esta entrega não executou testes automatizados nem consulta à instalação IXC.
A primeira coleta real precisa confirmar filtros e paginação da API; o JSON
registra limites de catálogo, histórico ou estrutura quando a fonte não responde.
