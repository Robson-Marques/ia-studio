---
schema: prompt-framework/v1
id: ia-studio.module.system
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-14
---

# Módulo System

## Responsabilidade e limite

Administra versão, atualização, backups, restauração e flags locais da instalação.
Orquestra scripts operacionais; não executa a atualização pesada dentro do
processo da API.

## Entradas e saídas

- Entradas: ações do administrador local autenticado e tags disponíveis.
- Saídas: operações auditáveis, arquivos de backup e histórico/log de execução.

## Dependências e consumidores

- Dependências: `core/` para permissão/settings, Prisma, Git e scripts do host.
- Consumidores: painel de Administração da instalação e operador local.

## Contratos, invariantes e dados

- Contrato detalhado: [README de System](../../../platform-api/src/modules/system/README.md).
- Uma operação por vez; estado terminal fica persistido e é recuperável pelo
  polling. Operações atuam somente sobre a aplicação informada.
- `system_upgrades` e `system_restores` mantêm histórico local.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/system/system.module.ts` | Composição dos serviços de sistema | Grafo de providers ativos |
| `platform-api/src/modules/system/README.md` | Endpoints e invariantes | Descrição detalhada vigente |
| `platform-api/src/modules/system/version.service.ts` | Resolução das versões e tags | Versão corrente e candidatas |
| `scripts/upgrade.sh`, `scripts/backup-full.sh`, `scripts/restore-full.sh` | Operações no host | Efeitos de atualização e backup |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Specs locais: nenhum arquivo `*.spec.ts` sob `modules/system/` foi encontrado
  no inventário desta revisão.
- Riscos/lacunas: operação de QR/PM2 do WAHA é externa e não é executada por
  este módulo nem por esta limpeza.
