# Registro de mudança — Frente de Conversas unificadas (chat hub + Visão de IA + resolução de LID)

```yaml
record_id: record.frente-conversas-unificadas
type: change-record
status: active
created_at: 2026-12-11
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.doctrine.documentation
rmme: docs/architecture/index.md
```

## Pedido

Reunir, em um só menu "Conversas", WhatsApp e ConnectChat; igualar o atendimento
nos dois canais; expor ao operador uma Visão da IA por conversa; tornar
honesta a exibição de contato (nome + telefone real, nunca LID disfarçado de
telefone); cortar a lentidão perceptível da UI; e, no caminho, limpar o
histórico sujo do WhatsApp para novas conversas chegarem com o código já
consertado. Trabalho executado entre `v0.12.74` e `v0.13.9`.

## Progresso das frentes

| Frente | Entrega | Status |
|---|---|---|
| Hub unificado de Conversas | `platform-admin/src/pages/Conversas/Hub.jsx` + menu novo no `Layout.jsx` | **concluída** (v0.12.90) |
| Atendimento ConnectChat (espelha WhatsApp) | `ConnectchatAttendanceService` + tabelas `comm_connectchat_attendance` e `comm_connectchat_attendance_events` + endpoints | **concluída** (v0.12.92–v0.12.95) |
| Mídia por endereço público no ConnectChat | `sendMediaByUrl` + `POST /comm/connectchat/conversations/:id/media-url` | **concluída** (v0.12.96) |
| Visão da IA por conversa | `AiConversationViewController` + `AiViewModal.jsx` nos dois canais | **concluída** (v0.12.96) |
| Regra de identificação da Nete (código, não prompt) | `ConnectchatAutoResponderService.sendReply` | **concluída** (v0.12.99) |
| Exibição honesta de contato (nome + telefone, sem fallback) | `whatsapp.constants.js` (`formatPhone`/`formatPhoneOrId`) + ChatList/ChatWindow/Hub | **concluída** (v0.13.1–v0.13.4) |
| Normalização de dados no boot (correção da raiz, não fallback em leitura) | `WhatsappDataNormalizerService` (contact_name + resolução retroativa de LID) | **concluída** (v0.13.3–v0.13.6) |
| Limpeza do histórico WhatsApp (execução única) | `WhatsappHistoryWipeService` + flag `system.wipe_whatsapp_history_v0_13_7` | **concluída** (v0.13.7) |
| Performance (cortar blurs + Modal/Drawer sem framer-motion) | `index.css`, `theme/liquid-glass.css`, `ui/overlay.jsx`, `ui/form.jsx`, `ui/primitives.jsx`, `ui/appshell.jsx` | **concluída** (v0.13.6–v0.13.7) |
| Faxina de código morto | 5 telas órfãs de Agentes + 1 `.bak` removidos | **concluída** (v0.13.9) |

## Escopo (concluído)

- Um só menu **Conversas** na sidebar, com lista interleaved de WhatsApp +
  ConnectChat (selo por canal), filtros em largura total no topo (Todas /
  Minhas / Aguardando / IA, com badges de contagem) e busca por nome ou
  telefone. O detalhe de cada canal é reusado em modo embutido (`embedded` +
  `selectedChatId`/`selectedConversationId`); as telas standalone de cada canal
  continuam intactas.
- Atendimento no ConnectChat com as MESMAS ações do WhatsApp — assumir,
  liberar, transferir (pessoa/fila/equipe), encerrar e reabrir — espelhando as
  regras do `ChatAssignmentService`. As conversas do ConnectChat vêm AO VIVO do
  sistema externo; a nossa base guarda apenas o estado de atendimento nas
  tabelas aditivas `comm_connectchat_attendance` e, para histórico,
  `comm_connectchat_attendance_events`.
- Visão da IA por conversa (`AiViewModal.jsx`) nos dois canais: resumo do
  `AiTechnicalCase`, status, hipóteses (possível/provável/confirmada/descartada),
  ações tomadas e evidência coletada. Rota `GET /ai/conversations/{connectchat|whatsapp}/:id`.
  Read-only; sem permissão nova (reusa a permissão de leitura de cada canal).
- Envio de mídia por endereço público no ConnectChat: o NOSSO backend baixa a
  URL e envia pelo mesmo caminho do anexo, já que o ConnectChat só aceita
  texto e arquivo nativo. Erros de download/validação viram mensagem clara,
  nunca botão morto.
- Identificação da Nete no primeiro turno vira regra de código em
  `ConnectchatAutoResponderService.sendReply`: se é a primeira resposta da Nete
  na conversa e o texto gerado pelo modelo não menciona "Nete", o backend
  prepende `Eu sou a Nete, da Newnet.` Humanização do corpo preservada;
  identificação não depende do modelo obedecer prompt.
- Exibição de contato sem fallback: `formatPhone` só formata BR (55 + 10/11
  dígitos) ou E.164 entre 10 e 13 dígitos (teto 13 porque LID da WAHA ocupa
  14-15); `formatPhoneOrId = formatPhone(phone) || ''`; regra do nome em
  cabeçalho e lista é `contact_name || formatPhone(phone) || 'não identificado'`.
  Nunca "ID xxx" nem "+id" cru. Nome em cima, telefone embaixo, como o próprio
  WhatsApp mostra.
- Normalização de dados no boot (`WhatsappDataNormalizerService`, execução via
  `onModuleInit` com `setImmediate`): (1) apaga `contact_name` igual ao
  `display_name` do business da connection — cura o histórico gravado antes da
  v0.13.1 quando o sync ocasionalmente usava o pushName do próprio business
  como notifyName do outro lado; (2) chama `GET /api/{session}/lids?limit=&offset=`
  (`listWahaLidMappings` em `waha.client.ts`) e atualiza `phone` dos chats cujo
  valor atual é um LID para o telefone real resolvido pela WAHA. Idempotente.
  Correção da RAIZ, nunca fallback em leitura.
- Limpeza do histórico WhatsApp (`WhatsappHistoryWipeService`, execução única):
  no primeiro boot da v0.13.7, apaga em uma transação `comm_whatsapp_messages`,
  `comm_whatsapp_chat_events` e `comm_whatsapp_chats`; marca
  `system.wipe_whatsapp_history_v0_13_7` em settings para não repetir.
  ConnectChat não é tocado.
- Performance: removido `backdrop-filter: blur()` de sidebar/topbar/toast/input/
  botão/menu do usuário/modal backdrop; `.ap-glass-soft` baixou blur(10)→blur(4);
  `--ap-glass-blur` baixou 14→6; `::after` com `mix-blend-mode: screen` dos
  balões removido; Modal e Drawer SEM framer-motion (entrada instantânea).
  `motion.span` dos Tabs/SegmentedControl mantido (caminho não crítico).
- Resolução de LID — endpoints oficiais (doc `how-to/contacts` da WAHA):
  `GET /api/{session}/lids/{lid}` (direto), `GET /api/{session}/lids?limit=&offset=`
  (lote) e `GET /api/contacts?contactId=&session=` (contato com `number`).
  O `getWahaContactName` antigo chamava `/api/{session}/contacts/{chatId}` (path),
  que NÃO é a forma documentada e por isso dava 404 — corrigido na v0.13.6.
  Dependência crítica: no engine NOWEB, esses endpoints só respondem com
  `config.noweb.store.enabled=true`; `isWahaStoreEnabled` detecta e loga aviso
  explícito quando está desligado.
- Faxina (v0.13.9): removidos 5 arquivos órfãos de IA
  (`pages/IA/Agentes.jsx`, `AgenteEditor.jsx`, `AgenteImportar.jsx`,
  `pages/IA/editor/AgentVersionsModal.jsx`, `ContentReviewTab.jsx`; pasta
  `pages/IA/editor/` removida inteira) — as rotas `/ia/agentes*` já eram
  redirect pra `ConfiguracoesIA`. Removido
  `connectchat-auto-responder.service.ts.bak`. Linha residual de metering SaaS
  (`executions_month`) removida do README do `automation`.

## Fora de escopo (nesta frente, registrados como próximos passos)

- Resolver a limitação do Store NOWEB: habilitar `config.noweb.store.enabled=true`
  na sessão da Newnet exige recriar a sessão + re-escanear o QR, decisão
  operacional do Robson. Até isso acontecer, LIDs de chats novos continuam sem
  telefone real e a varredura retroativa também não resolve.
- Telemetria no painel mostrando por connection: engine, `store_enabled`, qtd
  de mapeamentos LID→telefone, com botão "habilitar Store" que faz o POST e
  avisa do re-scan.
- `workflow.agent-validation@1.0.0` da Nete (frente 4 do record 2026-12-03).
- Enxugar/migrar `docs/ESTADO-e-handoff.md` (lacuna no RMME).
- Git hygiene: 21 branches de feature/fix pendentes + `main` ausente da
  remote + `studio-workflow-sobre-v68` ausente da remote. Frente B do plano
  2026-12-11.

## Arquivos tocados (resumo; detalhes por tag no `CHANGELOG.md`)

### Criados
- `platform-admin/src/pages/Conversas/Hub.jsx` — hub unificado.
- `platform-admin/src/pages/Conversas/AiViewModal.jsx` — modal de Visão da IA (reusado nos dois canais).
- `platform-api/src/modules/ai/connectchat/ai-conversation-view.controller.ts` — endpoint `GET /ai/conversations/{connectchat|whatsapp}/:id`.
- `platform-api/src/modules/comm/connectchat/connectchat-attendance.service.ts` — regras de atendimento espelhadas do WhatsApp.
- `platform-api/src/modules/comm/connectchat/connectchat-attendance.repository.ts` — porta única ao banco; `recordEvent`+`timeline`.
- `platform-api/src/modules/comm/connectchat/dto/transfer-connectchat.dto.ts` — DTO da transferência.
- `platform-api/src/modules/comm/connectchat/dto/send-connectchat-media-url.dto.ts` — DTO da mídia por URL.
- `platform-admin/src/pages/ConnectChat/TimelineModal.jsx` — histórico de atendimento do ConnectChat.
- `platform-api/src/modules/comm/whatsapp/whatsapp-data-normalizer.service.ts` — normalização no boot (contact_name + LID→telefone).
- `platform-api/src/modules/comm/whatsapp/whatsapp-history-wipe.service.ts` — limpeza de histórico (execução única).
- `platform-admin/src/services/ai-view.js` e `platform-admin/src/services/connectchat.js` (`getConnectchatTimeline`, `sendConnectchatMediaUrl`, `claimConnectchat`, `releaseConnectchat`, `transferConnectchat`, `closeConnectchatAttendance`, `reopenConnectchatAttendance`).

### Alterados (recortes relevantes)
- `platform-api/prisma/schema.prisma` — `ConnectchatAttendance` e `ConnectchatAttendanceEvent` (aditivos, keyados por id externo da conversa).
- `platform-api/src/modules/comm/comm.module.ts` — registro dos novos serviços + `SettingsModule`.
- `platform-api/src/modules/comm/connectchat/connectchat-inbox.controller.ts` — endpoints de atendimento + mídia por URL.
- `platform-api/src/modules/comm/connectchat/connectchat-inbox.service.ts` — anexo do estado de atendimento no `listConversations`; `sendMediaByUrl`.
- `platform-api/src/modules/ai/connectchat/connectchat-auto-responder.service.ts` — regra de identificação da Nete no primeiro turno (`sendReply`).
- `platform-api/src/shared/integration/waha.client.ts` — `getWahaPhoneByLid` com segunda tentativa via `/api/contacts?contactId=&session=`; `getWahaContactName` passa a usar o endpoint oficial; `listWahaLidMappings` novo; `isWahaStoreEnabled` novo.
- `platform-api/src/modules/comm/whatsapp/whatsapp-waha-inbound.service.ts` — descarta `notifyName` quando igual ao `display_name` do business.
- `platform-api/src/modules/ai/connectchat/technical-case.repository.ts` — `findLatestCaseWithDetails` para a Visão da IA.
- `platform-admin/src/App.jsx` — rota `/conversas` + `React.lazy` nas páginas.
- `platform-admin/src/components/Layout/Layout.jsx` — menu novo "Conversas"; "Equipes e Filas" como menu geral.
- `platform-admin/src/pages/WhatsApp/MessageComposer.jsx`, `ChatWindow.jsx`, `ChatList.jsx`, `Conversas.jsx` — hooks `embedded`/`selectedChatId`, `AiViewModal`, botão de histórico, botão "Desvincular cliente" no header.
- `platform-admin/src/pages/ConnectChat/Conversas.jsx` — barras de ações iguais ao WhatsApp, botão de IA, modais.
- `platform-admin/src/pages/WhatsApp/whatsapp.constants.js` — `formatPhone` com teto de 13 dígitos, `formatPhoneOrId` sem rótulo "ID".
- `platform-admin/src/ui/overlay.jsx`, `platform-admin/src/ui/primitives.jsx`, `platform-admin/src/ui/form.jsx`, `platform-admin/src/ui/appshell.jsx`, `platform-admin/src/ui/ui.css` — Modal/Drawer sem framer-motion, backdrop-filters cortados.
- `platform-admin/src/theme/liquid-glass.css`, `platform-admin/src/index.css` — `--ap-glass-blur` 14→6, `ap-glass-soft` blur 10→4, remoção do `::after`, remoção de blur de sidebar/topbar.
- `platform-admin/src/pages/WhatsApp/PdfThumbnail.jsx` — worker PDF.js empacotado como `.js`.
- `CLAUDE.md` — regra do glossário da Nete adicionada à Definição de Pronto.
- `docs/glossario-nete.md` — base de RAG viva alimentada a cada mudança.
- `docs/ESTADO-e-handoff.md`, `platform-api/src/modules/comm/README.md`, `platform-api/src/modules/ai/README.md`, `platform-admin/README.md` — frente de Conversas documentada.
- `platform-api/src/modules/automation/README.md` — remoção de resíduo de metering SaaS (v0.13.9).

### Removidos (v0.13.9)
- `platform-admin/src/pages/IA/Agentes.jsx`, `AgenteEditor.jsx`, `AgenteImportar.jsx`.
- `platform-admin/src/pages/IA/editor/AgentVersionsModal.jsx`, `ContentReviewTab.jsx` (pasta `editor/` removida).
- `platform-api/src/modules/ai/connectchat/connectchat-auto-responder.service.ts.bak`.

## Decisões tomadas

- Hub reusa as telas standalone de cada canal em modo embutido, evitando um
  terceiro renderizador duplicado.
- Atendimento do ConnectChat é modelado como tabela aditiva (`ConnectchatAttendance`
  + `ConnectchatAttendanceEvent`), keyado pelo id externo da conversa — as
  conversas em si continuam vindo ao vivo do sistema externo.
- Exibição de contato é honesta: sem o Store do NOWEB habilitado na WAHA, LID
  é visível como "não identificado", nunca disfarçado como telefone.
- Correção de dados vai no BANCO (`WhatsappDataNormalizerService`), não via
  cura em leitura — a tentativa de cura em leitura da v0.13.2 foi revertida
  na v0.13.3 por ser fallback oculto.
- Identificação da Nete não depende do modelo obedecer prompt — é prepended
  no ponto único de envio.
- Limpeza de histórico é execução única (marcada em settings) para dar partida
  limpa; ConnectChat fora porque as conversas vêm ao vivo.

## Evidências e comandos

- Documental: diff dos commits entre `cf7e469` (v0.13.9) e os ancestrais até o
  topo da série; cada tag tem entrada no `CHANGELOG.md` com descrição de
  mudanças e `notes` de validação sugerida.
- Backend: `tsc --noEmit -p tsconfig.json` limpo em todas as tags.
- Frontend: `npm run build` verde em todas as tags (2866 módulos após as
  remoções da v0.13.9; mesmo número de antes, confirmando que os arquivos
  removidos já não entravam no bundle).
- Não há validação em host; as `notes` de cada entrada do `CHANGELOG`
  explicitam "valide em produção" quando pertinente.

## Riscos, lacunas, rollback, próxima ação

- **Risco atual:** telefone de chats com LID só aparece quando (a) o Store do
  NOWEB for habilitado na sessão WAHA, com re-scan de QR, ou (b) o chat
  receber uma mensagem que o `getWahaPhoneByLid` conseguir resolver. Nenhuma
  outra saída documentada pela WAHA.
- **Lacuna:** telemetria do Store não existe no painel — operador não vê
  por que o LID não resolve.
- **Rollback:** revertível por tag (`painel Configurações > Atualização` aplica
  tag anterior). A limpeza do histórico (v0.13.7) é destrutiva no banco: um
  rollback de versão não restaura os registros apagados; o backup prévio sim.
- **Próxima ação:** Frente B — git hygiene (21 branches + `main` ausente
  + `studio-workflow-sobre-v68` ausente). Plano próprio quando aprovado.
