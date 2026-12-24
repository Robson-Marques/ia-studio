---
record_id: record.identidade-modelo-esforco-ia
type: change-record
status: completed
created_at: 2026-12-22
updated_at: 2026-12-22
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
module: docs/architecture/modules/ai.md
---

# Modelo e esforço na identidade da IA

## Alteração

- O cartão Identidade permite escolher o modelo do catálogo da conexão e o
  esforço de raciocínio. Sem catálogo, o identificador pode ser informado.
- O modelo permanece em `AiAgent.model`; o novo campo opcional
  `AiAgent.reasoning_effort` guarda baixo, médio, alto ou extra alto. Nulo herda
  a preferência da conexão. O schema é aplicado pelo `prisma db push` do upgrade.
- O executor encaminha o esforço a cada chamada, sujeito à compatibilidade do
  provedor/modelo. O campo integra snapshots e exportação/importação do agente.

## Fontes e verificação

- `platform-admin/src/pages/IA/AgentInferenceFields.jsx` e `ConfiguracoesIA.jsx`:
  seleção e salvamento na identidade.
- `platform-api/prisma/schema.prisma`, `agents/agent-runner.service.ts` e
  `providers/llm-provider.service.ts`: persistência e despacho.
- Prisma Client gerado; builds NestJS e Vite e `git diff --check` aprovados.
  Não houve chamada real ao provedor neste checkout. A disponibilidade dos modelos
  e níveis depende da conexão e do provedor.
