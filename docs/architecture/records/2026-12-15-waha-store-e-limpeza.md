---
record_id: record.waha-store-e-limpeza
type: change-record
status: completed
created_at: 2026-12-15
updated_at: 2026-12-15
concluded_at: 2026-12-15
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
---

# WAHA NOWEB Store e limpeza de histórico

## Objetivo

Corrigir o diagnóstico que mostrava LIDs sem resolução quando a sessão WAHA
NOWEB estava sem Store e permitir limpar o histórico local de uma conexão
WhatsApp sem afetar outras conexões ou o restante da instalação.

## Mudança concluída

- Sessões NOWEB novas recebem `config.noweb.store.enabled=true` e
  `config.noweb.store.fullSync=true`.
- A reconciliação por boot preserva a configuração NOWEB que a sessão já possui.
- O painel oferece ação confirmada para remover e recriar somente a sessão WAHA
  selecionada; a reconexão requer leitura de QR e pode sincronizar mensagens
  antigas de volta ao IA Studio.
- O README do módulo Comm registra consulta do ID e SQL transacional limitado a
  `connection_id`, removendo análises, eventos, mensagens e chats. ConnectChat,
  templates, conexões e demais dados não são atingidos.

## Fontes alteradas

- `platform-api/src/shared/integration/waha.client.ts`
- `platform-api/src/modules/comm/whatsapp/whatsapp-waha-pairing.service.ts`
- `platform-api/src/modules/comm/whatsapp/whatsapp-numbers.controller.ts`
- `platform-admin/src/pages/WhatsApp/numeros/LidDiagnosticsPanel.jsx`
- `platform-api/src/modules/comm/README.md`

## Verificação

- Spec focada do cliente WAHA: 3/3 casos aprovados.
- Build NestJS da API e build Vite do painel aprovados.
- Gates S1, S2, S3 e S4 estáticos aprovados; `git diff --check` aprovado.
- Não houve pareamento nem smoke contra sessão WAHA real neste checkout; S4
  continua exigindo validação no host quando duas aplicações coabitam.

## Operação da sessão existente

Depois de aplicar a v0.13.38, abrir o diagnóstico do número, usar **Habilitar
captura**, confirmar e ler o novo QR. Se o histórico local precisar ficar vazio,
executar o SQL documentado depois da reconexão e da sincronização completa.
