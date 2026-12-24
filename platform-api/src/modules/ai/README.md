# Módulo `ai/` — AI Platform + Studio (Fase 5)

Plataforma de IA dedicada e orientada a integrações: agentes com loop de
tool-calling, RAG (pgvector), memória, aprovações, colaboração entre agentes e
MCP Client. **Nada de segmento** no core — as
capacidades de negócio entram por Providers/Tools/Templates.

## Princípios herdados
- Tabelas `ai_*` pertencem implicitamente à instalação dedicada.
- Credenciais de LLM vivem em **Connections categoria AI** (Secret AES-256-GCM). A IA nunca chama a API externa direto — passa pelo `LlmProviderService` (HTTP puro, sem SDK).
- Automatismos nascem OFF: `AiApprovalPolicy.is_active=false`, `AiMcpServer.is_active=false`.
- Registries declarativos (diretriz 35): `LlmProviderRegistryService`, `ToolRegistryService`, nó `AGENT` no `NodeRegistryService`.

## Submódulos
- **providers/** — `ILlmProvider` + registry; impl OpenAI-compatible (serve OpenRouter/Groq/DeepSeek/Mistral/Azure via `base_url`) e Anthropic; `LlmProviderService` (fachada connection→secret→provider). Requisições podem definir esforço baixo/médio/alto/extra alto; Codex CLI o encaminha como config por execução e OpenAI-compatible o recebe somente em modelos de raciocínio compatíveis. Sem esforço explícito, o serviço pode usar `default_reasoning_effort` salvo na conexão quando o modelo suporta esse controle.
- **orchestrator/** — `AiOrchestratorService`: resolve a melhor Connection AI ativa (fallback/menor custo) quando o agente não fixa `connection_id`.
- **agents/** — CRUD + versões (draft/publish/rollback) + export/import (sem secrets); `AgentRunnerService` (loop tool-calling) envia modelo e `reasoning_effort` do agente em cada chamada. Esforço nulo herda o padrão da conexão; o LLM aplica apenas em modelos compatíveis. `agent-persona`, `prompt-security`.
- **tools/** — catálogo (`ai_tools`), `ToolRegistryService` (handlers builtin), `ToolRuntimeService` (resolve→gate de aprovação→executa→loga), `builtin-tools.ts` (genéricas: consultar_faq, memory_read/write, http_request, connection_execute, enviar_whatsapp, enviar_notificacao, executar_sql, gerar_documento, consultar_especialista), cron de retenção de logs.
- **knowledge/** — RAG: bases/documentos/chunks; `EmbeddingsService` (pgvector `<=>` + fallback cosseno em `embedding_json`; índice HNSW idempotente no boot); `parse-source` (TXT/MD/URL nativo; PDF/DOCX via libs opcionais), `chunker`.
- **memory/** — perfis escopados (SESSION/CONTACT/WORKFLOW/AGENT) com TTL/max_items.
- **approvals/** — política genérica (diretriz 31) + fila de aprovações; `ApprovalPolicyService.evaluate` decide se uma ação exige revisão.
- **collaboration/** — regras entre agentes (diretriz 16); `consult()` recebe o `runAgent` por parâmetro (evita ciclo com o runner).
- **mcp/** — MCP Client (diretriz 15): cadastra servidor, sincroniza/descobre tools (HTTP/SSE via JSON-RPC; STDIO só metadado na V1).
- **nodes/** — nó `AGENT` (integra com a Automação — Fase 4). O `AiModule` importa o `AutomationModule` (que exporta `NodeRegistryService`); a Automação NÃO importa o `AiModule`.
- **seed/** — registra os providers LLM (OpenAI, Anthropic) no boot e semeia as tools builtin no catálogo local. Só providers de IA ativos e implementados aparecem para configuração de conexão.

## pgvector (deploy)
O `db push` desta fase exige a extensão no Postgres:
```sql
CREATE EXTENSION IF NOT EXISTS vector;
```
Sem ela, o RAG cai automaticamente para similaridade cosseno em aplicação
(lendo `embedding_json`) — mais lento, porém funcional.

## Rotas (para o front)
`ai/agents` (CRUD, `/:id/versions`, `/:id/publish`, `/:id/execute`, `/:id/runs`, `/:id/export`, `import`),
`ai/knowledge/bases` (+ `/:id/documents`, `/:id/query`),
`ai/memory/profiles` (+ `/:id/entries`),
`ai/tools`, `ai/approvals` (+ `/policies`, `/:id/decide`),
`ai/collaboration`, `ai/mcp` (+ `/:id/sync`, `/:id/tools`),
`ai/conversations/{connectchat|whatsapp}/:id` — **Visão da IA por conversa** (read-only): o que a Nete juntou e decidiu em UMA conversa — caso técnico ativo (ou o último) com hipóteses, ações tomadas e evidência coletada. Reusa as mesmas permissões de leitura de cada canal (sem permissão nova). Projeção segura: NÃO expõe tool-ids, configurações nem segredos.
O nó `AGENT` aparece automaticamente em `automation/workflows/nodes/catalog`.

## Nete — identificação no primeiro turno (regra de código)

`ConnectchatAutoResponderService.sendReply` prepende `Eu sou a Nete, da Newnet.` quando for a PRIMEIRA resposta da Nete na conversa (sinal: `ai.connectchat.last_answer.<id>` ainda não existe em settings) e o texto gerado pelo modelo não menciona "Nete" (case-insensitive). Evita o vazamento clássico em que o modelo escolhia só "Bom dia, <nome>! Como posso ajudar?" e não se apresentava. Humanização do corpo preservada; identificação não depende do modelo obedecer prompt.

## ConnectChat — limites do auto-responder

`connectchat-auto-responder.service.ts` coordena o polling e a execução do agente.
As responsabilidades com estado ou efeitos externos ficam separadas:

| Arquivo | Responsabilidade |
|---|---|
| `connectchat-auto-responder-cursor.service.ts` | Cursor por conversa, checkpoint, claim e conclusão transacional. |
| `connectchat-authenticated-link.service.ts` | Pedido e acompanhamento do vínculo autenticado; só continua para a mesma identidade e referência IXC após a aprovação/prova da PWA. |
| `connectchat-auto-responder-reply.service.ts` | Supressão de eco, identificação obrigatória no primeiro turno e envio pelo inbox. |
| `connectchat-response-format.ts` | Funções puras para detectar resposta repetida e formatar frases. |

O caminho de consentimento e retomada em `poll()` é comportamento ativo, não
código legado: validar cliente e identidade, concluir o pedido autenticado,
esperar o estado de vínculo e só então retomar a resposta. `DT-006` registra a
remoção dos métodos realmente sem chamadas e a preservação deste fluxo.
