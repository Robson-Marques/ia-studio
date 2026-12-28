---
schema: prompt-framework/v1
id: ia-studio.module.comm
type: module-record
status: active
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
updated_at: 2026-12-15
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
- Sessões NOWEB novas já ativam o Store; sessões antigas exigem ação confirmada
  no diagnóstico e novo escaneamento de QR.
- ConnectChat permite vincular e desvincular o código IXC com permissão de
  vínculo. O PDF pagina o histórico na origem até a sequência da exportação,
  incluindo nomes e tipos dos anexos. O reset local não apaga a origem.
- Ações HTTPS rotuladas são renderizadas no painel e no PWA. A Central oficial
  recebe uma solicitação de CTA de URL e o WAHA recebe `sendButtons` com uma
  ação de URL. Recusas são informadas ao operador. A confirmação do botão no
  cliente depende do suporte da Central e do motor WAHA instalado.
- O ConnectChat ordena por atividade e registra a leitura por operador. A API
  de integração fornece a última mensagem e a sequência do último contato.

## Arquivos-fonte autoritativos

| Caminho | Responsabilidade curta | Autoridade |
|---|---|---|
| `platform-api/src/modules/comm/comm.module.ts` | Composição dos canais | Grafo de providers ativos |
| `platform-api/src/modules/comm/README.md` | Contratos e operações dos canais | Descrição detalhada vigente |
| `platform-api/src/modules/comm/whatsapp/` | Central Nivoo, WAHA, inbox e templates | Transporte e estado WhatsApp |
| `platform-api/src/modules/comm/connectchat/` e `attendance/` | Canal ConnectChat e atendimento comum | Operações e dados compartilhados |

## Comandos, testes e riscos

- Comando de compilação: `pnpm --dir platform-api build`.
- Specs localizadas: `platform-api/src/modules/comm/whatsapp/waha-session-diagnostics.spec.ts`
  e `platform-api/src/shared/integration/waha.client.spec.ts`.
- Risco operacional: a recriação de uma sessão existente encerra o pareamento e
  exige QR; a sincronização completa pode reimportar mensagens antigas.
