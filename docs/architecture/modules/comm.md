---
schema: prompt-framework/v1
id: ia-studio.module.comm
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-14
---

# Módulo Communication

## Responsabilidade e limite

É o guarda-chuva de canais de comunicação: WhatsApp (Central Nivoo e WAHA),
ConnectChat, e-mail, templates e atendimento compartilhado. Cada canal conserva
seu transporte e suas operações específicas; regras de negócio ISP ficam em
`isp/`.

## Entradas e saídas

- Entradas: painel, automações, webhooks de canais e conexão ativa.
- Saídas: mensagens, eventos inbound/outbound, mídia e estado de atendimento.

## Dependências e consumidores

- Dependências: `integration/` para Connections/Secrets, `core/` para ACL e
  auditoria, `automation/` para eventos/ações.
- Consumidores: painel, `ai/` e `automation/`.

## Contratos, invariantes e dados

- Contrato detalhado: [README de Comunicação](../../../platform-api/src/modules/comm/README.md).
- Equipes/filas e estado de atendimento ficam em fronteira neutra; sessões,
  credenciais e mensagens continuam isoladas por canal/Connection.
- O Store WAHA NOWEB exige configuração e novo escaneamento de QR na instalação.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/comm/comm.module.ts` | Composição dos canais | Grafo de providers ativos |
| `platform-api/src/modules/comm/README.md` | Contratos e operações dos canais | Descrição detalhada vigente |
| `platform-api/src/modules/comm/whatsapp/` | Central Nivoo, WAHA, inbox e templates | Transporte e estado WhatsApp |
| `platform-api/src/modules/comm/connectchat/` e `attendance/` | Canal ConnectChat e atendimento comum | Operações e dados compartilhados |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Spec localizada: `platform-api/src/modules/comm/whatsapp/waha-session-diagnostics.spec.ts`.
- Riscos/lacunas: habilitação do Store em produção depende de ação operacional
  documentada em `docs/architecture/index.md`.
