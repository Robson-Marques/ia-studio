# Registro de mudança — Adoção do Studio Workflow (memória estrutural + contrato operacional)

```yaml
record_id: record.adocao-studio-workflow
type: change-record
status: active
created_at: 2026-12-03
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
```

## Pedido

Alinhar o IA Studio ao Studio Workflow, que em 2026-11-29 (4.2.1/4.2.2) passou a
exigir ajustes posteriores a todo o trabalho já feito aqui. As frentes são
executadas em ordem, uma por vez, com checkpoint.

## Progresso das frentes

| Frente | Entrega | Status |
|---|---|---|
| 1 — Memória estrutural (`structural-documentation`) | RMME `docs/architecture/index.md` + `records/` + protocolo de leitura | **concluída** |
| 3 — Contrato operacional (`software-delivery-contract`) | Índice operacional `docs/operations/index.md` | **concluída** |
| 2 — READMEs de módulo ausentes | `core`, `dashboards`, `devtools` | **concluída** |
| 4 — Validação comportamental (`agent-validation`) | scorecard/cenários da Nete | pendente (próxima — plano próprio) |

## Escopo (concluído)

- RMME no contrato canônico: identidade, mapa de módulos, inventário de arquivos
  autoritativos, contratos, operação, registros ativos e lacunas — apontando as
  fontes, sem copiar.
- Índice operacional instanciando `workflow.software-delivery-contract@1.0.0`:
  stack/versões, dependências, config, dados, dev/prod, saúde (`GET /health`),
  porta, instalação, atualização, rollback/roll-forward e backup/recuperação —
  apontando `deploy-e-versionamento.md`, `scripts/`, `schema.prisma` e `.env.example`.

## Fora de escopo

- Qualquer alteração de código, schema, ACL ou comportamento (frentes só de
  documentação, disciplina `workflow.doctrine.documentation`).
- Frente 4 (`agent-validation`) — plano próprio, com checkpoint.
- Alterar os materiais do Studio Workflow (somente leitura).
- Enxugar/migrar o `ESTADO-e-handoff.md` — registrado como lacuna no RMME.

## Arquivos tocados

- **Criados:** `docs/architecture/index.md`, `docs/architecture/records/2026-12-03-adocao-rmme.md`, `docs/operations/index.md`, `platform-api/src/modules/core/README.md`, `platform-api/src/modules/dashboards/README.md`, `platform-api/src/modules/devtools/README.md`.
- **Fontes apontadas (não alteradas):** `CLAUDE.md`, `docs/diretrizes-arquiteturais.md`,
  `docs/architecture-baseline.md`, `docs/base-replicavel.md`, `docs/deploy-e-versionamento.md`,
  `docs/operations/newnet-production.md`, `docs/divida-tecnica.md`, READMEs de módulo,
  `docs/capabilities/*`, `docs/ESTADO-e-handoff.md`, `scripts/`, `platform-api/.env.example`,
  `platform-api/src/main.ts`, `platform-api/src/shared/health/health.controller.ts`,
  `scripts/ecosystem.config.js`.
- Nenhum contrato público, invariante ou runtime mudou.

## Decisões tomadas

- O RMME é o estado canônico; o `ESTADO-e-handoff.md` é histórico consultável.
- READMEs de módulo são, por ora, a fonte autoritativa de cada módulo; registros
  de módulo canônicos (`modules/<slug>.md`) ficam como etapa futura.
- Versão em produção não entra no RMME — permanece em `git tag` + `CHANGELOG.md`.
- Documentos operacionais ficam num índice único que aponta o runbook, em vez de
  `installation.md`/`update.md`/`preview.md`/`recovery.md` separados (permitido pelo contrato).
- Ordem das frentes: 1 → 3 → 2 → 4 (decisão do Robson "vai em ordem").

## Evidências e comandos

- Documental: sem build. Verificação executada: todos os caminhos referenciados
  pelo RMME existem (0 links quebrados). O índice operacional declara fatos
  confirmados no repo (health `GET /health`, porta `PORT` default 3000, PM2
  fork api+worker, restore-full vs restore-backup, `.env.example`).

## Riscos, lacunas, rollback, próxima ação

- **Risco:** baixo (documentação); link quebrado é lacuna de documentação, não falha de runtime.
- **Lacunas (no RMME):** Node não pinado; READMEs de `core`/`dashboards`/`devtools`; Blueprint não adotado; `agent-validation` não formalizado; `ESTADO-e-handoff.md` a enxugar.
- **Rollback:** remover os arquivos criados (sem efeito colateral).
- **Próxima ação:** frente 4 — `agent-validation` (validação comportamental da Nete), em plano próprio por ser a maior. Frente 2 (READMEs) concluída: `core`/`dashboards`/`devtools` documentados a partir da leitura do código (rotas, permissões, consumidores confirmados).

## Links

- RMME: [`docs/architecture/index.md`](../index.md)
- Índice operacional: [`docs/operations/index.md`](../../operations/index.md)
- Regras do projeto: [`CLAUDE.md`](../../../CLAUDE.md)
