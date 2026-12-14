---
schema: prompt-framework/v1
id: ia-studio.module.automation
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-14
---

# Módulo Automation

## Responsabilidade e limite

Recebe eventos e executa workflows versionados por meio do engine, scheduler,
catálogo de templates, notificações e workers. Providers continuam sob
`integration/`; cada canal de comunicação continua sob `comm/`.

## Entradas e saídas

- Entradas: gatilhos manuais, eventos, calendários e webhooks de fluxo.
- Saídas: execuções/logs, ações de nós, notificações e eventos publicados.

## Dependências e consumidores

- Dependências: Event Bus, broker, `integration/`, `comm/`, `ai/` e `core/`.
- Consumidores: painel, módulos que publicam eventos e workers da API.

## Contratos, invariantes e dados

- Contrato detalhado: [README de Automation](../../../platform-api/src/modules/automation/README.md).
- A API enfileira; workers executam. Versões publicadas são imutáveis e o
  scheduler respeita estado de publicação e flags operacionais.
- Execuções, logs, versões e notificações são estado local da instalação.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/automation/automation.module.ts` | Composição do módulo | Providers e imports ativos |
| `platform-api/src/modules/automation/README.md` | Fluxo e submódulos | Descrição detalhada vigente |
| `platform-api/src/shared/events/README.md` | Envelope e catálogo de eventos | Contrato entre produtores/consumidores |
| `platform-admin/src/pages/Automacao/` | Edição e operação visual | Comportamento da UI; fronteiras no RMME |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`; painel:
  `pnpm --dir platform-admin build`.
- Specs locais: nenhum arquivo `*.spec.ts` sob `modules/automation/` foi
  encontrado no inventário desta revisão.
- Riscos/lacunas: criação de fluxo e execução real exigem ambiente com broker e
  Connections configurados; a compilação não substitui esse smoke operacional.
