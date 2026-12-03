# Registro de mudança — Adoção da Memória Estrutural (RMME)

```yaml
record_id: record.adocao-rmme
type: change-record
status: active
created_at: 2026-12-03
policy_refs:
  - workflow.structural-documentation@1.0.0
rmme: docs/architecture/index.md
```

## Pedido

Alinhar o IA Studio ao Studio Workflow, que em 2026-11-29 (workflow 4.2.1) passou
a exigir a **Documentação Estrutural Viva** (`workflow.structural-documentation@1.0.0`):
o RMME em `docs/architecture/index.md`, registros de mudança em
`docs/architecture/records/` e o protocolo obrigatório de leitura seletiva. Essa
exigência é posterior a todo o trabalho já feito aqui; o ponto de entrada do
método não existia — por isso o método "não estava sendo seguido".

## Escopo

- Criar o RMME (`docs/architecture/index.md`) no contrato canônico: identidade,
  mapa de módulos, inventário de arquivos autoritativos, contratos, operação,
  registros ativos e lacunas — apontando as fontes existentes, sem copiar.
- Criar `docs/architecture/records/` e este primeiro change-record.

## Fora de escopo

- Qualquer alteração de código, schema, ACL ou comportamento (frente só de
  documentação, disciplina `workflow.doctrine.documentation`).
- Instanciar `software-delivery-contract` (frente 3) e `agent-validation`
  (frente 4) — ficam para planos próprios, com checkpoint.
- Alterar os materiais do Studio Workflow (somente leitura).
- Enxugar/migrar o `ESTADO-e-handoff.md` — registrado como lacuna.

## Módulos, consumidores, contratos e arquivos tocados

- **Criados:** `docs/architecture/index.md`, `docs/architecture/records/2026-12-03-adocao-rmme.md`.
- **Fontes apontadas (não alteradas):** `CLAUDE.md`, `docs/diretrizes-arquiteturais.md`,
  `docs/architecture-baseline.md`, `docs/base-replicavel.md`, `docs/deploy-e-versionamento.md`,
  `docs/operations/newnet-production.md`, `docs/divida-tecnica.md`, READMEs de módulo,
  `docs/capabilities/*`, `docs/ESTADO-e-handoff.md`, `scripts/`.
- Nenhum contrato público ou invariante mudou.

## Decisões tomadas

- O RMME é o estado canônico; o `ESTADO-e-handoff.md` passa a ser histórico
  consultável, não o ponto de entrada.
- READMEs de módulo são, por ora, a fonte autoritativa de cada módulo; registros
  de módulo canônicos (`modules/<slug>.md`) ficam como etapa futura.
- Versão em produção não entra no RMME — permanece em `git tag` + `CHANGELOG.md`.

## Decisões abertas

- Quando promover READMEs a `docs/architecture/modules/<slug>.md`.
- Se/como enxugar o `ESTADO-e-handoff.md` sem perder histórico (migrar estado
  para o RMME, histórico para `CHANGELOG`/records).
- Prioridade entre frente 3 (software-delivery-contract) e frente 4 (agent-validation).

## Evidências e comandos

- Documental: sem build. Verificação prevista: conferir que os caminhos
  referenciados pelo RMME existem no repositório (links não quebrados).
- Sem tag/deploy associados (mudança documental); segue a governança normal de
  versão quando o Robson decidir versionar junto de outra frente.

## Riscos, lacunas, rollback, próxima ação

- **Risco:** baixo (documentação). Um link quebrado é lacuna de documentação, não
  falha de runtime.
- **Lacunas:** READMEs de `core`/`dashboards`/`devtools` ausentes; Blueprint não
  adotado; `software-delivery-contract`/`agent-validation` não instanciados.
- **Rollback:** remover os dois arquivos criados (nenhum efeito colateral).
- **Próxima ação:** checkpoint com o Robson; se aprovado, frente 3
  (software-delivery-contract canônico sobre o que já existe em `deploy-e-versionamento.md` + `scripts/`).

## Links

- RMME: [`docs/architecture/index.md`](../index.md)
- Regras do projeto: [`CLAUDE.md`](../../../CLAUDE.md)
