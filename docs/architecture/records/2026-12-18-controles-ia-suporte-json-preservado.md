---
record_id: record.controles-ia-suporte-json-preservado
type: change-record
status: completed
created_at: 2026-12-18
updated_at: 2026-12-18
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
---

# Controles de IA restaurados sem alterar o JSON v3

## Objetivo

Restaurar a barra de conexão, modelo e esforço que desapareceu ao converter a
Análise de suporte em coleta v3. O JSON solicitado pelo usuário continua sendo
a evidência original do IXC e não recebe resultado, resumo nem configuração da
IA.

## Decisões e comportamento

- A barra apresenta mês, janela fixa de 60 dias, escopo, assunto quando
  selecionado, conexão de IA pelo nome cadastrado, modelo, esforço e ação de
  geração. Não recupera a opção financeira, que não pertence à coleta v3.
- A execução salva conexão, modelo e esforço nas colunas já existentes de
  `isp_support_analyses`; o backend valida a conexão ativa e compatibilidade do
  esforço com o provider/modelo. A chamada usa `LlmProviderService` via
  `AiModule`, nunca acesso HTTP direto.
- A leitura IXC e a persistência do JSON v3 acontecem antes da chamada da IA.
  A IA produz um relatório Markdown separado, com síntese factual e IDs reais.
  `support-analysis.export.js`, o schema v3, o dicionário e o exemplo JSON não
  fazem parte desta mudança.
- O contexto da IA contém IDs, mensagens, respostas, solução, datas, status,
  assunto, acesso/contrato, histórico relacionado, campos de estrutura
  operacionais e cobertura. Campos diretos de nome, documento, telefone,
  endereço e e-mail são omitidos; textos de mensagem mascaram documentos,
  telefones, e-mails e credenciais reconhecidos.
- A geração da IA é dividida em lotes e consolidação. O checkpoint registra
  respostas concluídas e uso de tokens/custo após cada chamada. Ao continuar uma
  falha, a coleta v3 e os lotes de IA concluídos são reaproveitados; o usuário
  continua usando a conexão/modelo/esforço salvos naquela execução.
- A tela continua sem renderizar o relatório em cards; cada execução concluída
  oferece download separado de Markdown e do JSON original. A IA não infere
  causa, resultado, reincidência, duplicidade ou reabertura sem evidência.
- A etapa de IA consome a cota da conta escolhida; esforço menor pode reduzir
  tokens de raciocínio, mas não garante custo ou duração. Uma falha de cota
  deixa a coleta disponível e permite continuar depois.

## Arquivos e documentação

- Painel: `AnaliseSuporte.jsx` restaura os seletores e envia as opções; a lista
  mantém o JSON e oferece também o Markdown gerado pela IA.
- API: DTOs recebem conexão/modelo/esforço; `support-analysis.service.ts`
  persiste as opções e executa a etapa depois da coleta; `support-analysis.ai.ts`
  divide o contexto, chama LLM e grava o checkpoint independente.
- `support-analysis.export.js`, dicionário, exemplo e contrato de campos JSON
  v3 permanecem inalterados.
- Capability Contract, RMME, módulo ISP, README do painel, glossário da Nete,
  CHANGELOG e este record descrevem a separação JSON/Markdown.

## Verificação e entrega

- Build de produção da API (`nest build`) e do painel (`vite build`): passaram.
- `git diff --check`: passou.
- Testes automatizados e conexões reais IXC/IA não foram executados nesta entrega.
