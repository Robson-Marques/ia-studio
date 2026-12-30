---
schema: prompt-framework/v1
id: ia-studio.module.ai
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-22
---

# Módulo AI

## Responsabilidade e limite

Executa agentes, ferramentas, conhecimento/RAG, memória, aprovações, MCP e
análise de atendimento. Regras verticais de ISP pertencem a `isp/`; transporte
de canais pertence a `comm/`; conexões e segredos pertencem a `integration/`.

## Entradas e saídas

- Entradas: painel, automações, tools ISP, mensagens e provedores LLM configurados.
- Saídas: respostas, chamadas de tools, eventos e registros locais de execução.

## Dependências e consumidores

- Dependências: `integration/` para providers/secrets, `automation/` para o nó
  `AGENT`, `comm/` para comunicação e `core/` para identidade/permissões.
- Consumidores: painel, `automation/`, `isp/` e `devtools/`.

## Contratos, invariantes e dados

- Contrato detalhado: [README do módulo AI](../../../platform-api/src/modules/ai/README.md).
- Agentes e dados `ai_*` pertencem à instalação; credenciais LLM vêm de
  Connections/Secrets; ações sujeitas a aprovação passam pelo Tool Runtime.
- Contrato LLM aceita esforço baixo/médio/alto/extra alto. O provider Codex
  aplica a configuração na invocação; OpenAI só recebe o campo em modelos de
  raciocínio reconhecidos. Extra alto é validado contra suporte conhecido por
  família/modelo; a cota continua sendo determinada pela conta e pelo provedor.
- Quando o consumidor não envia esforço, `LlmProviderService` usa o padrão da
  conexão se o provider e modelo suportarem; opções por execução têm precedência.
- Configurações da IA edita `AiAgent.model` e `AiAgent.reasoning_effort` no cartão
  Identidade. O executor encaminha o esforço do agente em cada chamada; valor
  nulo herda o padrão da conexão. O catálogo vem da conexão vinculada.
- O ConnectChat associa o cadastro único localizado pelo documento e retoma
  o pedido pelo vínculo retornado pelo inbox, sem confirmação textual adicional.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/ai/ai.module.ts` | Composição e dependências Nest do módulo | Grafo de providers ativos |
| `platform-api/src/modules/ai/README.md` | Contratos e limites de domínio | Descrição detalhada vigente |
| `platform-api/src/modules/ai/providers/llm.interface.ts` e `llm-provider.service.ts` | Contrato e despacho das requisições LLM | Parâmetros compartilhados entre consumidores e providers |
| `platform-api/src/modules/ai/connectchat/connectchat-auto-responder.service.ts` e `connectchat-*.service.ts` | Orquestração, cursor, vínculo e resposta ConnectChat | Fluxo ativo do auto-responder |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Specs relacionadas: `platform-api/src/modules/ai/connectchat/*.spec.ts`.
- Riscos/lacunas: a UI geral de autoria do agente ainda não cobre todo o contrato
  de `roteiro` e `action_permissions` (DT-009).
