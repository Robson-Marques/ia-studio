# Comunicação e canais — `comm/`

`comm/` é o módulo guarda-chuva de comunicação. Os canais têm pastas e
integrações próprias; atribuição, equipes e filas ficam no submódulo neutro
`attendance/`. Este README é a entrada comum e as seções abaixo documentam em
detalhe WhatsApp e ConnectChat.

O método oficial usa a API integradora da Central Nivoo, que opera a Meta Cloud API. O contrato externo é `CONTRATO-CONSUMO-REMOTO-WHATSAPP.md` v2.6.0, mantido no projeto `PARA-SERVIDOR-INTEGRADOR/whatsapp-central/docs`; o IA Studio não recebe webhook nem guarda token Meta direto. Como segunda opção, o módulo oferece **WAHA não oficial**, com várias sessões por QR Code. O container e a chave técnica da WAHA pertencem à infraestrutura local da instalação; cada Connection guarda apenas seu segredo HMAC cifrado e sua sessão independente.

## Preparação e ativação

1. Na Central, cadastrar a instalação Newnet em **Plataforma → Consumidores integradores**, com `installation_id`, origem HTTPS exata do painel e chave interna. Sem esses dados o canal permanece desconfigurado e não há envio.
2. Em **WhatsApp → Números → Configuração da Central**, informar `installation_id`, origem HTTPS e chave no campo secreto. O backend usa somente `https://integracoes.nivoo.dev.br`. Essa configuração técnica não aparece no gerenciador genérico de conexões.
3. Ainda em **WhatsApp → Números**, usar **Meta oficial** para abrir o onboarding da Central. O `launch_url` contém segredo no fragmento e não é persistido/logado. Após `CONNECTED`, listar as conexões da Central e sincronizar os números locais.
4. Para a opção não oficial, usar **Conectar por QR Code**, confirmar o aviso e ler o QR. URL, porta e chave não são solicitadas no painel: `scripts/waha-container.js` provisiona o container local durante instalação/upgrade. Cada Connection usa uma sessão `iastudio-<connection_id>` e webhook HMAC próprio. Automações WAHA ficam desligadas por padrão.
5. Publicar a versão no servidor e testar os dois métodos com instalações reais antes de declarar o canal operacional.

## Donos do fluxo

| Arquivo | Responsabilidade |
| --- | --- |
| `shared/integration/nivoo-whatsapp.client.ts` | HTTP autenticado da Central, paginação, onboarding, mensagens, mídia, templates e jobs. |
| `integration/registry/providers/whatsapp-nivoo.provider.ts` | Provider oficial; secret do consumidor e operações pela Central. |
| `integration/registry/providers/whatsapp-waha.provider.ts` | Provider não oficial; sessão, texto/mídia, leitura e health da WAHA. |
| `whatsapp/nivoo-connections.service.ts` | Mapeia cada número remoto à `Connection` local, confirma posse e desconexão. |
| `whatsapp/nivoo-sync.service.ts` | Sincroniza conversas e mensagens; eco de saída não dispara atendimento/IA. Faz importação inicial sem reexecutar automação histórica e reconcilia jobs. |
| `whatsapp/whatsapp-waha-*` | Criação/pairing de sessões, webhook HMAC, normalização inbound e estado da conexão WAHA. |
| `whatsapp/whatsapp-orchestrator.service.ts` | Resolve conexão ativa por ID, tag, padrão ou prioridade; recebe `job_id` do envio assíncrono. |
| `whatsapp/whatsapp-inbox.*` | Escopo de atendimento, janela de 24h, envio manual e proxy binário autenticado de mídia. |
| `whatsapp/whatsapp-templates.*` | Catálogo local e sincronização/criação/edição/exclusão por meio da Central. |
| `attendance/` | Atribuição, transferência, encerramento, reabertura, equipes e filas locais. |
| `connectchat/` | Canal interno ConnectChat via `Connection` ativa do Integration Manager, com polling incremental por `serverSequence`. |

O painel consulta e grava a configuração técnica oficial por `GET/PUT /comm/whatsapp/numbers/setup`, cria/consulta sessões de onboarding, sincroniza e desconecta em `/comm/whatsapp/numbers`. WAHA usa `POST /comm/whatsapp/numbers/waha`, pairing/restart por número e `POST /api/webhooks/whatsapp/waha`. O container fica exposto somente em `127.0.0.1`, preserva sessões em volume Docker por aplicação e alcança o webhook da API por `host.docker.internal`. O download de mídia passa por `GET /comm/whatsapp/chats/:id/media/:mediaId`, exige sessão e permissão locais e responde bytes. Na WAHA, a API prepara a mídia por `chatId+messageId`, o backend valida `/api/files/`, reconstrói a URL sobre o host local e limita a leitura a 32 MB. Base64 nunca é persistido.

O webhook da sessão assina `message.any`: mensagens recebidas entram como `INCOMING` e mensagens enviadas no aparelho (`fromMe`) entram como `OUTGOING`; o eco dos envios da API é deduplicado por `connection_id+external_id`. Para mídia enviada pelo painel, a bolha provisória é reconciliada pelo eco com o `chatId+messageId` canônico da WAHA; o proxy também recompõe referências históricas com o JID observado e o `external_id`. Isso vale para imagem, figurinha, áudio, vídeo e documento. Quando o WEBJS fornece `@lid`, o backend consulta `/api/{session}/lids/{lid}` para obter o telefone `pn`. O JID observado permanece em `remote_history.waha_chat_id` e é sempre ele que volta à WAHA no envio; o campo `phone` guarda apenas o telefone exibível. No boot, a configuração é reaplicada por `PUT` e conversas antigas que guardaram o LID como telefone são reconciliadas sem mudança de schema.

O nome do contato segue a mesma precedência validada no Control Leads: `payload.pushName`, `payload.notifyName`, `_data.notifyName`, `_data.pushName` e, por fim, Contacts API da sessão (`name`, `pushname`, `shortName`). A UI baixa imagem/figurinha/áudio automaticamente apenas quando a mensagem entra na área visível; vídeo e documento continuam sob ação explícita para evitar tráfego pesado inesperado.

`comm_whatsapp_chats` e `comm_whatsapp_messages` guardam IDs da Central, ID Meta quando existir, campos ricos e metadados de mídia. Mensagens de entrada novas mantêm `inbound_event_published=false` até o evento de atendimento ser persistido; a sincronização reprocessa as pendentes após falha. `comm_nivoo_whatsapp_sync_checkpoint` guarda o marco da importação e `comm_nivoo_whatsapp_outbound_jobs` guarda o estado dos POSTs aceitos. A Central é a fonte das mensagens; a base local sustenta atendimento e busca. POST de envio não tem retry automático para evitar duplicação.

Cada número recebe rascunhos nativos dos templates de alerta de plantão, aviso de incidente e normalização ISP. O usuário revisa e publica explicitamente esses modelos; o sync não publica rascunhos do sistema. Avisos ISP usam texto dentro da janela e template aprovado fora dela. O POST aceito gera um job `PENDING` nos logs de disparo/alerta; o cron consulta a Central e marca `SENT` ou `FAILED` somente após a resposta final.

Os providers diretos antigos `whatsapp-meta` e `whatsapp-ycloud` são desativados e retirados do runtime; o método oficial vigente é `whatsapp-nivoo` e o alternativo é `whatsapp-waha`. As linhas antigas de conexão, log e conversa ficam preservadas para auditoria, mas são excluídas das superfícies operacionais. Os segredos legados são desvinculados; os que não servem a nenhuma outra conexão ou servidor MCP são apagados.

Quando um Phone Number ID corresponde a exatamente uma conexão antiga, o espelho novo herda tags, prioridade, departamento, conexão padrão e vínculo do assistente. Correspondências ambíguas exigem conferência manual no painel.

## ConnectChat

O canal usa exclusivamente o adaptador HTTP do backend e uma **Connection**
ativa do Integration Manager (`provider_key = 'connectchat'`). Configure em
**Integrações → Conexões → Nova conexão → ConnectChat**:

- `api_url`: URL base da API, sem `/v1`;
- `actor_ref`: padrão `IA Studio:atendimento`;
- `timeout_ms`: opcional, padrão `10000`;
- `api_key`: chave técnica no campo de senha, cifrada pelo Secrets Manager.

O teste da conexão lista conversas para validar URL, chave e escopos. O
operador recebe `X-ConnectChat-Actor-Ref` derivado do usuário local. Chaves de
idempotência e `clientMessageId` são estáveis durante retries. A API atual
fornece `businessContactId` sem nome ou telefone do cliente.

A Nete usa a operação backend-only `closeConversation` depois que o caso N2 é
resolvido e a mensagem final foi enviada. O ConnectChat preserva o histórico,
publica `conversation.closed` e bloqueia novas mensagens naquela conversa. A
ação **Desvincular cliente** é diferente: mantém a conversa aberta, remove o
cadastro comercial e limpa contrato, acesso, caso e experimento locais para que
o próximo atendimento não herde o escopo anterior. Essa ação também existe no
WhatsApp (header do chat selecionado, só aparece quando há `linked_customer_name`).

### Atendimento do ConnectChat (espelha o WhatsApp)

As conversas do ConnectChat vêm AO VIVO do sistema externo — a nossa base NÃO
guarda mensagens/chats. O ESTADO DE ATENDIMENTO fica em tabelas aditivas,
keyadas pelo id externo da conversa:

- `comm_connectchat_attendance` — status, equipe, fila, atendente humano, timestamps.
  Regras espelhadas do `ChatAssignmentService` (humano é sempre `current_handler`;
  assumir da IA é normal; só bloqueia se OUTRO humano já pegou; operação em
  CLOSED, exceto reabrir, retorna 409).
- `comm_connectchat_attendance_events` — trilha best-effort de cada transição
  (CLAIMED / RELEASED / TRANSFERRED / CLOSED / REOPENED) com snapshot before/after.

Services: `ConnectchatAttendanceService` (claim/release/transfer/close/reopen +
`timeline(conversationId)`) e `ConnectchatAttendanceRepository` (porta única ao
banco). O `ConnectchatInboxService.listConversations` anexa `attendance` em cada
conversa para o inbox/hub filtrar sem round-trips.

Equipes, filas e operadores pertencem ao atendimento compartilhado. No painel,
o cadastro fica em `platform-admin/src/pages/Conversas/atendimento/`, as
consultas em `platform-admin/src/services/attendance.js` e o
`platform-admin/src/pages/Conversas/TransferModal.jsx` coleta o destino e o
motivo. Cada canal injeta sua própria ação de transferência; o componente comum
não importa serviço de WhatsApp nem conhece endpoints de canal. As rotas
legadas de administração continuam em `/whatsapp/equipes` e `/whatsapp/filas`
para preservar os endereços existentes.

### Identificação, exportação e ações de URL

O painel usa a permissão `comm.connectchat.link.customer` para identificar,
trocar ou desvincular o código IXC. A troca desvincula o cadastro anterior e
preserva as mensagens. `GET /comm/connectchat/conversations/:id/transcript.pdf`
exige leitura e pagina a origem até a sequência inicial da exportação. Os anexos
aparecem por nome e tipo no PDF.

Links HTTPS rotulados são exibidos como ações no painel e no PWA. O WAHA recebe
uma solicitação `sendButtons` com botão de URL. A Central oficial recebe uma
solicitação `cta_url`. Uma recusa é exibida como erro, sem envio silencioso de
texto. O endpoint de botões WAHA é marcado como obsoleto pelo fornecedor e sua
entrega depende do motor e da versão. A aceitação do CTA depende da Central.
Erros de transporte não provocam reenvio automático. Vários links rotulados
podem gerar mensagens individuais para manter uma ação por botão.

### Atividade e leitura do ConnectChat

O compositor mostra o microfone quando não há texto. A gravação usa o
navegador, permite pausar e ouvir a prévia e envia o arquivo como anexo
`AUDIO` pela integração existente. O navegador precisa de HTTPS ou localhost
e permissão de microfone. Trocar de conversa descarta a gravação local.

O envio empresarial aceita ações HTTPS estruturadas. O ConnectChat persiste
as ações e a PWA e o painel exibem os botões. A Nete continua o atendimento
do cadastro vinculado sem pedir confirmação textual adicional. O operador pode
usar Identificar cliente quando a conversa ainda não tiver cadastro associado.

A lista usa a última mensagem ou alteração do atendimento para ordenar as
conversas. A leitura local é registrada por operador quando o painel está
visível, focado e no fim do histórico. O separador indica a primeira mensagem
recebida após o último registro de leitura. O ConnectChat fornece a data da
última mensagem e a sequência da última mensagem do cliente na listagem.

### Mídia por endereço público no ConnectChat

Igual ao modal do WhatsApp — a diferença de baixo pano fica no README para quem
for ler o código: no WhatsApp quem busca a URL é a Central (Meta); no ConnectChat
o NOSSO backend baixa a URL e envia pelo mesmo caminho de anexo (o ConnectChat
só aceita texto e arquivo nativo). Rota: `POST /comm/connectchat/conversations/:id/media-url`
(`ConnectchatInboxService.sendMediaByUrl`); valida protocolo http(s), tamanho ≤ 100 MB,
e qualquer falha do download retorna erro claro — nunca botão morto.

## Endpoints principais

- `GET /comm/whatsapp/scope|chats|chats/:id|chats/:id/messages|chats/:id/window|chats/:id/media/:mediaId`
- `POST /comm/whatsapp/chats/:id/{send,read,claim,release,transfer,close,reopen}` e `GET :id/timeline`
- `POST /comm/whatsapp/send` — envio pelo orchestrator.
- `GET/POST /comm/whatsapp/templates` e `POST /comm/whatsapp/templates/sync`
- `GET /comm/whatsapp/numbers` e `POST /comm/whatsapp/numbers/:id/sync`
- `POST /comm/whatsapp/numbers/waha`, `GET /comm/whatsapp/numbers/:id/waha/pairing`, `POST /comm/whatsapp/numbers/:id/waha/restart` e `POST /comm/whatsapp/numbers/:id/waha/recreate-with-store`
- `POST /api/webhooks/whatsapp/waha` — webhook público WAHA com HMAC SHA-512.
- `GET/POST/PATCH /comm/attendance/{teams,queues}` e membros.
- `GET /comm/connectchat/{health,conversations}` e `GET /comm/connectchat/conversations/:id/messages?after_sequence=`
- `POST /comm/connectchat/conversations/:id/messages|receipts/{read,delivered}` e `PATCH /comm/connectchat/messages/:id`.
- `POST /comm/connectchat/conversations/:id/{claim,release,transfer,close,reopen}` — atendimento, permissão `comm.connectchat.write` + `@Auditable`.
- `GET /comm/connectchat/conversations/:id/timeline` — histórico de atendimento.
- `POST /comm/connectchat/conversations/:id/media-url` — enviar mídia por endereço público.

## Motor WAHA: NOWEB (Baileys)

O WAHA roda no motor **NOWEB (Baileys)**; o WEBJS foi aposentado e não é mais inicializado. `scripts/waha-container.js` recria o mesmo container (mesmo nome e mesmo volume `${appId}-waha-sessions` em `/app/.sessions`) com `WAHA_ENGINE=NOWEB`, `WHATSAPP_DEFAULT_ENGINE=NOWEB`, `WAHA_NOWEB_WA_VERSION=auto-web`, `WHATSAPP_RESTART_ALL_SESSIONS=True`, `WAHA_AUTO_START_DELAY_SECONDS=5`, `WAHA_WORKER_RESTART_SESSIONS=True`, `--restart unless-stopped` e rotação de log (50m x3). A troca de motor muda o namespace de sessão: os arquivos WEBJS antigos permanecem no volume (não são apagados) mas o NOWEB não os carrega — é necessário **refazer o pareamento por QR uma vez por número**.

Recuperação e diagnóstico (`whatsapp-waha-inbound.service.ts` + `waha-session-diagnostics.ts`): em `FAILED`/`STOPPED`, a sessão é reiniciada automaticamente por `POST /api/sessions/{session}/restart` **sem logout** (preserva a autenticação), no máximo 1x por sessão a cada 5 min, com trava anti-loop. O diagnóstico da queda (`reason`, `event`, mensagem, código e os 3 estados anteriores) é preservado no `config` da conexão, publicado como alerta operacional no Event Bus (`whatsapp.waha.session.alert`) e descrito no `status_detail` por causa — sem reduzir a um "offline" genérico. Causas: `ConnectFailure` (rede/socket, reconecta), `StreamReplaced` (checar 2ª instância), `ClientOutdated` (atualizar imagem; não reinicia), `LoggedOut` (exige QR; não reinicia), `TemporaryBan` (sem logout nem QR; não reinicia).

## Resolução de LID → telefone real (NOWEB)

A doc oficial da WAHA (`how-to/receive-messages` e `how-to/contacts`) confirma: no engine NOWEB o WhatsApp usa `@lid` como identificador principal em DMs, e o webhook NÃO entrega o telefone real escondido no payload. A ÚNICA forma de resolver `@lid` → `@c.us` é a API de Lids/Contacts:

- `GET /api/{session}/lids/{lid}` — mapeamento direto, devolve `{lid, pn}` (pn pode ser null).
- `GET /api/{session}/lids?limit=&offset=` — **lote**, lista todos os mapeamentos conhecidos pela sessão.
- `GET /api/contacts?contactId=&session=` — contato completo com `number`. **CUIDADO:** `session` vai como QUERY, não no path. O `getWahaContactName` antigo usava `/api/{session}/contacts/{chatId}` (path) e caía em 404 — corrigido na v0.13.6.

**Dependência CRÍTICA:** no NOWEB a WAHA só responde os endpoints de Lids/Contacts quando `config.noweb.store.enabled=true` na sessão. Sessões novas são criadas com Store e `fullSync` ligados. Sessões existentes preservam a configuração atual; não recebem essa mudança no `PUT` de reconciliação.

Para uma sessão existente com Store desligado, o painel oferece **Habilitar captura**. A ação pede confirmação, remove somente a sessão WAHA daquele número (incluindo autenticação e dados locais da sessão), cria outra com Store e `fullSync=true`, e exige escanear um novo QR. A sincronização completa pode trazer mensagens antigas para o IA Studio. Se o objetivo também for apagar o histórico local, faça a limpeza SQL abaixo **depois de reconectar e aguardar a sincronização**.

### Diagnóstico e varredura on-demand pelo painel (v0.13.30)

Até a v0.13.29 o único jeito de saber se a resolução de LID estava rodando era `grep` nos logs do PM2 no servidor. A v0.13.30 expôs isso pro painel via `WhatsappDiagnosticsController`:

- `GET /comm/whatsapp/connections/:id/lid-diagnostics` — devolve `{ connectionId, storeEnabled, sessionFound, totalChats, pendingLidChats }`. Read-only, só leitura.
- `POST /comm/whatsapp/connections/:id/resolve-lids` — chama a varredura agora, retorna `{ ..., mappingsCount, updated }`. Exige `integrations.connections.write`.

Consumidos pelo componente `LidDiagnosticsPanel` embutido no modal "QR Code" da página WhatsApp > Números (visível depois do número conectar). Quando o Store está desligado, o painel mostra o diagnóstico e oferece **Habilitar captura**, sempre atrás de confirmação explícita porque desconecta e recria a sessão.

Os métodos `diagnoseConnection(connectionId)` e `resolveConnectionNow(connectionId)` no `WhatsappDataNormalizerService` encapsulam a lógica — o boot continua chamando o `resolveLidPhonesForConnection` interno igual antes, o painel chama os novos. Sem duplicação.

## Rotinas de manutenção de dados (WhatsApp)

**`WhatsappDataNormalizerService`** — `onModuleInit` (via `setImmediate`, não bloqueia boot). Duas rotinas aditivas, idempotentes:

1. `normalizeContactNames` — `UPDATE comm_whatsapp_chats SET contact_name = NULL WHERE lower(trim(contact_name)) = lower(trim(display_name))`. Cura o histórico gravado antes da v0.13.1, quando o sync ocasionalmente usava o `pushName` do próprio business como `notifyName` do outro lado.
2. `resolveLidPhones` — para cada connection WAHA: verifica Store (se desligado, loga aviso explícito e pula), chama `listWahaLidMappings(refs)` (puxa o mapa inteiro de LID→pn em lote) e atualiza `phone` dos chats cujo valor atual bate com algum LID do mapa. Dado REAL vindo da WAHA entra no banco. Sem fallback: se a WAHA não devolveu `pn` pro LID, o chat fica como está (log).

**`WhatsappHistoryWipeService`** — execução **única** no boot da v0.13.7, apaga tudo de WhatsApp (chats, mensagens, eventos de atendimento) numa transação e marca `system.wipe_whatsapp_history_v0_13_7` em settings para não repetir. Conversas novas são criadas do zero com o código já consertado. ConnectChat não é tocado.

**Limpeza manual de uma conexão:** para apagar somente conversas locais de um número, primeiro identifique seu ID:

```sql
SELECT id, name
FROM integration_connections
WHERE provider_key = 'whatsapp-waha'
ORDER BY name;
```

Depois execute este bloco no PostgreSQL, substituindo `ID_DA_CONEXAO` pelo ID do número. O bloco aborta se o ID não for de uma conexão WhatsApp e apaga, dentro de uma transação, análises, eventos, mensagens e chats vinculados àquela conexão. Não altera outras conexões, ConnectChat, templates ou o restante do banco:

```sql
BEGIN;
DO $purge_whatsapp_connection$
DECLARE
  target_connection_id text := 'ID_DA_CONEXAO';
  analyses_deleted integer;
  events_deleted integer;
  messages_deleted integer;
  chats_deleted integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM integration_connections
     WHERE id = target_connection_id
       AND provider_key = 'whatsapp-waha'
  ) THEN
    RAISE EXCEPTION 'ID não pertence a uma conexão WhatsApp WAHA: %', target_connection_id;
  END IF;

  DELETE FROM ai_attendance_analyses
   WHERE chat_id IN (SELECT id FROM comm_whatsapp_chats WHERE connection_id = target_connection_id);
  GET DIAGNOSTICS analyses_deleted = ROW_COUNT;

  DELETE FROM comm_whatsapp_chat_events
   WHERE chat_id IN (SELECT id FROM comm_whatsapp_chats WHERE connection_id = target_connection_id);
  GET DIAGNOSTICS events_deleted = ROW_COUNT;

  DELETE FROM comm_whatsapp_messages
   WHERE chat_id IN (SELECT id FROM comm_whatsapp_chats WHERE connection_id = target_connection_id);
  GET DIAGNOSTICS messages_deleted = ROW_COUNT;

  DELETE FROM comm_whatsapp_chats WHERE connection_id = target_connection_id;
  GET DIAGNOSTICS chats_deleted = ROW_COUNT;

  RAISE NOTICE 'Apagados: % análises, % eventos, % mensagens, % chats',
    analyses_deleted, events_deleted, messages_deleted, chats_deleted;
END
$purge_whatsapp_connection$;
COMMIT;
```

## Exibição de contato no front (sem fallback)

- `platform-admin/src/lib/contact-format.js` (compartilhado pelos dois canais):
  - `formatPhone(phone)` — formata BR (55 + 10/11 dígitos) ou E.164 entre 10 e 13 dígitos; fora disso devolve `null`.
  - `formatPhoneOrId(phone)` — `formatPhone(phone) || ''`. Nunca mostra "ID" ou "+id" cru.
- Regra de nome (ChatList, ChatWindow, Hub): `contact_name || formatPhone(phone) || 'não identificado'`. Nome em cima, telefone embaixo — como o próprio WhatsApp mostra. Quando o LID é resolvido pela varredura, o telefone real aparece sozinho.

## Hub unificado de Conversas (front)

`platform-admin/src/pages/Conversas/Hub.jsx` — lista interleaved WhatsApp + ConnectChat em um só menu **Conversas** (fora dos grupos de cada canal, no topo do Layout; `FULL_BLEED_PATHS` inclui `/conversas`). Filtros no topo em largura total (Todas/Minhas/Aguardando/IA) com badges de contagem, busca por nome/telefone. Clicar abre o detalhe do canal em modo embutido (`embedded` + `selectedChatId`/`selectedConversationId`) — as telas standalone de cada canal seguem intactas e acessíveis.

Chamada pra WhatsApp pede `tab: 'all', take: 200` — o default do backend era `tab: 'mine'` e cortava a lista.
