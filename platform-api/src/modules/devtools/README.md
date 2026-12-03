# Módulo `devtools/` — Console do Desenvolvedor

"Postman interno" (diretriz 28): testa integrações e capacidades com payload
livre, **sempre via conexões do Integration Manager**. Ferramenta de depuração
local; não é superfície de negócio e não persiste dado de negócio — os retornos
são respostas vivas, não gravadas.

## Endpoints

Todos `POST /devtools/*`, permissão `DEVTOOLS_USE`, mutations auditadas no controller (`@Auditable`).

| Rota | O que faz |
|---|---|
| `/devtools/execute` | `IProvider.execute` com payload livre, via `connection_id` + `operation` + `params` |
| `/devtools/sql` | SQL **read-only** via conexão `DATABASE` (`sql.query`) |
| `/devtools/http` | Requisição HTTP livre para depurar integrações |
| `/devtools/ai` | Chamada de IA (via `LlmProviderService`) |
| `/devtools/tool` | Execução de uma tool do catálogo (via `ToolRuntimeService`) |

## Decisões e limites

- **Tudo via Integration Manager.** `execute`/`sql`/`tool` passam por
  `ConnectionsService.execute`, que gera `IntegrationLog` por chamada. A validação
  de SQL read-only mora **no provider** `DATABASE`, não aqui.
- **HTTP é chamada direta** do desenvolvedor (não passa por conexão); **segredos
  NUNCA são injetados** nesse caminho.
- **Sem persistência de negócio.** O resultado é devolvido vivo; nada é gravado.
- **Auditoria + redact.** Mutations auditadas; `redactSensitive` aplicado a
  `password`/`token`/`secret`/`api_key` nos registros.

## Consumidores

Painel (`platform-admin`), tela de Desenvolvedor. Depende de `ConnectionsService`
(`integration/`), `LlmProviderService` e `ToolRuntimeService` (`ai/`).
