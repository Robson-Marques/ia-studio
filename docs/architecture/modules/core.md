---
schema: prompt-framework/v1
id: ia-studio.module.core
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-14
---

# Módulo Core

## Responsabilidade e limite

Fornece identidade, autenticação, permissões, usuários, perfis, convites,
settings, flags e auditoria locais. Não contém atores ou escopos SaaS.

## Entradas e saídas

- Entradas: login local, comandos administrativos e leitura de configurações.
- Saídas: usuário autenticado, contexto ACL, valores de configuração e eventos
  auditáveis.

## Dependências e consumidores

- Dependências: Prisma e infraestrutura comum de auth/auditoria.
- Consumidores: todos os módulos NestJS e o painel da instalação.

## Contratos, invariantes e dados

- Contrato detalhado: [README Core](../../../platform-api/src/modules/core/README.md).
- Há um ator local; guards JWT e ACL protegem rotas; mutações sensíveis são
  auditadas. O perfil Administrador recebe novas permissões pelo seed.
- Dados incluem usuários, perfis, settings, flags, convites e log de auditoria.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/core/README.md` | Fronteiras e submódulos | Descrição detalhada vigente |
| `platform-api/src/modules/core/auth/core-auth.module.ts` | Composição de autenticação | Módulo Nest de auth |
| `platform-api/src/shared/permissions.constants.ts` | Catálogo único de permissões | Chaves consumidas por guards e UI |
| `platform-api/prisma/schema.prisma` | Modelos locais e relações | Fonte única de schema |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Specs locais: nenhum arquivo `*.spec.ts` sob `modules/core/` foi encontrado
  no inventário desta revisão.
- Riscos/lacunas: mudanças de schema devem seguir o fluxo de migração/upgrade;
  não limpar dados por inferência.
