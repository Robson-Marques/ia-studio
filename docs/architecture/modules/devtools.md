---
schema: prompt-framework/v1
id: ia-studio.module.devtools
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-14
---

# Módulo Devtools

## Responsabilidade e limite

Oferece ferramentas de diagnóstico local para executar providers, SQL
read-only, HTTP, IA e tools. Não é superfície de negócio e não persiste
resultado de chamada.

## Entradas e saídas

- Entradas: comandos explícitos do desenvolvedor autenticado e autorizado.
- Saídas: resposta viva do provider ou ferramenta; ações de depuração são auditadas.

## Dependências e consumidores

- Dependências: `integration/` para Connections/Providers, `ai/` para LLM e Tool
  Runtime, `core/` para ACL/auditoria.
- Consumidores: bancada do `platform-admin`.

## Contratos, invariantes e dados

- Contrato detalhado: [README Devtools](../../../platform-api/src/modules/devtools/README.md).
- SQL permitido é read-only e validado pelo provider DATABASE.
- HTTP livre não injeta secrets; respostas não são persistidas como dados de negócio.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/devtools/devtools.module.ts` | Composição e imports | Grafo de providers ativos |
| `platform-api/src/modules/devtools/README.md` | Rotas e limites de segurança | Descrição detalhada vigente |
| `platform-admin/src/pages/Desenvolvedor/` | Bancada e ações disponíveis | Superfície de operador local |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`; painel:
  `pnpm --dir platform-admin build`.
- Specs locais: nenhum arquivo `*.spec.ts` sob `modules/devtools/` foi
  encontrado no inventário desta revisão.
- Riscos/lacunas: HTTP livre exige cautela de rede e permanece separado do fluxo
  autenticado por Connection.
