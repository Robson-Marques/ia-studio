# Índice operacional — IA Studio (vertente Newnet)

```yaml
id: ia-studio.delivery-contract
type: operations-index
status: active
updated_at: 2026-12-13
policy_refs:
  - workflow.software-delivery-contract@1.0.0
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
```

> Instancia o contrato de software instalável/atualizável/conferível. Declara o
> mínimo operacional **apontando as fontes autoritativas** (runbook + scripts +
> schema), sem duplicar. Item ainda inexistente é marcado `ausente`/`desconhecido`,
> nunca suposto. RMME: [`../architecture/index.md`](../architecture/index.md).

## Separação de responsabilidades

| Camada | Onde vive | Fonte autoritativa |
|---|---|---|
| Código do projeto | `platform-api/`, `platform-admin/`, `platform-api/prisma/`, `scripts/` | este repositório |
| Infraestrutura | PostgreSQL (cluster), Redis, Nginx, PM2, certificados, caminhos `/opt` `/etc` `/var` | host Debian; derivada por `app-id` |
| Ambiente de execução | SO, runtime Node, credenciais injetadas (`.env`), porta, DNS, storage | `/etc/iastudio/apps/<app-id>.env`; [`operations/newnet-production.md`](newnet-production.md) |

`app-id` é a identidade operacional de uma instalação dedicada — **não** é tenant,
workspace nem cliente dentro da aplicação.

## Contrato mínimo

| Item | Declaração | Fonte |
|---|---|---|
| Stack e versões | NestJS 10 + Fastify + Prisma (API); React 19 + Vite 5 + Tailwind (painel); PostgreSQL + pgvector; Redis; BullMQ; PM2; Nginx. **Node: não pinado** (ver Lacunas) | `CLAUDE.md`, `platform-api/package.json`, `platform-admin/package.json` |
| Dependências do sistema | Debian (root, sem sudo); PostgreSQL (porta do cluster descoberta, não fixa 5432); Redis; Nginx; Node/npm; certbot (Let's Encrypt); extensão `pgvector` garantida pelo administrador do cluster | [`deploy-e-versionamento.md`](../deploy-e-versionamento.md), `scripts/install-dedicated.sh` |
| Dependências da aplicação | manifestos npm das duas apps; registry privado `@studio-ux-ds` exige `--gitlab-token` no build do painel | `scripts/install-dedicated.sh`, `scripts/README.md` |
| Configuração | `/etc/iastudio/apps/<app-id>.env`, carregado por `dotenv/config` no bootstrap; segredos só via Secrets Manager (AES-256-GCM), nunca no `.env` em texto nem no chat. Exemplo sem segredos: [`platform-api/.env.example`](../../platform-api/.env.example) | `platform-api/src/main.ts`, `platform-api/.env.example` |
| Dados | PostgreSQL `iastudio_<app_id>` + pgvector (`schema.prisma` é a fonte única); Redis DB explícito por app; storage `/var/lib/iastudio/apps/<app-id>`; backups `/var/backups/iastudio/apps/<app-id>` | `platform-api/prisma/schema.prisma`, [`deploy-e-versionamento.md`](../deploy-e-versionamento.md) |
| Desenvolvimento | sem build local obrigatório (o Windows do Robson não tem Node); os builds rodam no servidor | `scripts/README.md` |
| Produção | PM2 modo fork: `<app>-api` (`dist/main.js`) + `<app>-worker` (`dist/worker.js`), `max_memory_restart 600M`; worker em processo separado (estado em Redis/Postgres) | `scripts/ecosystem.config.js` |
| Saúde | `GET /health` — público (`@Public`), sem auth; usado pelo `install.sh` para confirmar que a API subiu | `platform-api/src/shared/health/health.controller.ts` |
| Escuta | porta via env `PORT` (default `3000`), `listen` em `0.0.0.0`; domínio/vhost HTTPS por app via Nginx; domínio/porta recusados se já pertencerem a outro produto do host | `platform-api/src/main.ts`, `deploy-e-versionamento.md` |

## Instalação

Pré-requisitos, ordem, passos e diagnóstico de falha estão no runbook
[`deploy-e-versionamento.md`](../deploy-e-versionamento.md) (§"Recriar o ambiente"
e §"Contrato de uma aplicação instalada"). Resumo:

- `scripts/install.sh` → encaminha para `scripts/install-dedicated.sh`, que clona
  a `--source-revision` (tag) do repositório da vertente em `/opt/<app-id>` e deriva
  banco/role, Redis, PM2, storage, backup e vhost do `app-id`.
- `scripts/provision-dedicated-schema.sh` inicializa o schema limpo (SQL a partir de
  schema vazio; sem `ALTER TABLE` manual).
- Resultado esperado: PM2 `-api`/`-worker` online, vhost+HTTPS ativos, `GET /health` ok.

## Atualização e retorno (rollback / roll-forward)

Operação normal pelo painel em **Configurações → Administração da instalação**
(dispara `upgrade.sh`, log persistido). Garantias:

1. busca tags remotas antes de resolver a versão instalada; se várias tags válidas apontarem para o mesmo `HEAD`, considera instalada a maior semver da linha do CHANGELOG; só oferece tag **descendente** da instalada (tag maior de outra branch é ignorada);
2. cria backup próprio **antes** do build;
3. `prisma db push` **sem** `--accept-data-loss` — recusa perda e falha de forma explícita; passo idempotente `SCHEMA_HOUSEKEEPING` prepara objetos antes do push;
4. compila e reinicia **somente** os processos da própria aplicação; valida saúde;
5. **fail-safe:** build/migração falha → a aplicação permanece na revisão anterior (sem fallback silencioso nem reversão destrutiva automática);
6. **limite de rollback declarado:** rollback não desfaz migração destrutiva por mágica; o backup pré-upgrade + `restore-full.sh` são o caminho de recuperação/roll-forward;
7. coordenação de release com o ConnectChat (`/opt/connectchat-newnet`): mesma tag, backup cifrado, migrações, rebuild de containers, conclui só após `GET /v1/health` saudável — bancos/segredos/processos seguem separados.

As tags são imutáveis e cada release deve receber uma tag nova. O fetch pode
falhar sem bloquear a tela: nesse caso o endpoint usa as tags locais e informa
`remote_synced=false`. Detalhes de release e recuperação estão no
[`deploy-e-versionamento.md`](../deploy-e-versionamento.md).

Uso manual excepcional: `scripts/upgrade.sh --to <tag> --upgrade-id <uuid> --repo-path /opt/<app-id>`.

## Backup e recuperação

- `scripts/backup-full.sh` / `scripts/restore-full.sh` — pacote completo da
  aplicação, lock por `app-id`; dump `--clean --if-exists`; a restauração preserva
  o schema `public`, garante `pgvector` e **mantém a aplicação parada se não
  conseguir recuperar o banco**. O backup contém segredos — permissões restritas e
  armazenamento seguro.
- `scripts/restore-backup.sh` — utilitário de restauração **somente do banco** a
  partir de um dump `.sql`/`.sql.gz` (não é o fluxo de pacote do painel).
- Dados SaaS históricos usam o fluxo seletivo auditável (`scripts/migration/`) e
  **nunca** são restaurados diretamente na aplicação dedicada.
- Endpoints/serviço do painel: `platform-api/src/modules/system/` (`backup.service.ts`, `system.controller.ts`).

## Prévia / conferência

A prévia é o **produto real** instalado, não mockup: a aplicação em execução no
seu domínio, com `GET /health` saudável e o log de operação acompanhado pelo
painel durante install/upgrade/backup. Smoke real (consulta IXC registrada nos
logs de integração/tool) é o critério de pronto de cada frente funcional. Imagem
estática ou demonstração fictícia não comprova funcionamento.

## Lacunas operacionais

- **Node não pinado:** sem `engines.node` nos `package.json` nem `.nvmrc`; a versão
  de runtime do servidor não é verificável pelo repositório. Registrar quando
  confirmada no host.
- **Documentos operacionais segmentados** (`installation.md`/`update.md`/`preview.md`/
  `recovery.md`): não existem como arquivos separados; por decisão do projeto, este
  índice aponta o runbook único [`deploy-e-versionamento.md`](../deploy-e-versionamento.md)
  — permitido pelo contrato enquanto a leitura seletiva continuar possível.
