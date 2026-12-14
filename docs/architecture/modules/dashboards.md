---
schema: prompt-framework/v1
id: ia-studio.module.dashboards
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-14
---

# Módulo Dashboards

## Responsabilidade e limite

Entrega agregações read-only para a visão consolidada da instalação. Não grava
dados, não lê logs crus e não inspeciona o broker no caminho da requisição.

## Entradas e saídas

- Entradas: requisição autenticada do painel.
- Saídas: contagens agregadas de automação, mensagens, notificações e Connections.

## Dependências e consumidores

- Dependências: Prisma e ACL local.
- Consumidores: dashboard do `platform-admin`.

## Contratos, invariantes e dados

- Contrato detalhado: [README Dashboards](../../../platform-api/src/modules/dashboards/README.md).
- Endpoint `GET /dashboards/summary`, somente leitura. Métricas sem fonte
  disponível retornam estado explícito (`n/d`/`not_configured`).
- Lê agregações de execuções, mensagens WhatsApp, notificações e Connections.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/dashboards/dashboards.module.ts` | Composição | Grafo de providers ativos |
| `platform-api/src/modules/dashboards/README.md` | Endpoint, dados e limites | Descrição detalhada vigente |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Specs locais: nenhum arquivo `*.spec.ts` sob `modules/dashboards/` foi
  encontrado no inventário desta revisão.
- Riscos/lacunas: valores `n/d` indicam telemetria que não é exposta sem criar
  acoplamento indevido com o broker.
