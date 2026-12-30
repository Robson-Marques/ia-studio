import { createHmac, timingSafeEqual } from 'crypto';

export interface WahaSession {
  name: string;
  status: string;
  me?: { id?: string; pushName?: string } | null;
  engine?: string;
  [key: string]: unknown;
}

export interface WahaQr {
  mimetype: string;
  data: string;
}

export interface WahaRefs {
  apiUrl: string;
  apiKey: string;
  session: string;
}

export interface WahaRuntimeConfig {
  apiUrl: string;
  apiKey: string;
  webhookUrl: string;
}

interface WahaMediaRef {
  chatId: string;
  messageId: string;
}

const MAX_MEDIA_BYTES = 32 * 1024 * 1024;

export function localWahaRuntime(): WahaRuntimeConfig | null {
  const apiUrl = process.env.IASTUDIO_WAHA_URL?.trim().replace(/\/+$/, '') ?? '';
  const apiKey = process.env.IASTUDIO_WAHA_API_KEY?.trim() ?? '';
  const webhookUrl = process.env.IASTUDIO_WAHA_WEBHOOK_URL?.trim() ?? '';
  return apiUrl && apiKey && webhookUrl ? { apiUrl, apiKey, webhookUrl } : null;
}

export function resolveWahaRuntime(
  config: Record<string, unknown>,
  legacyApiKey = '',
): WahaRuntimeConfig | null {
  const local = localWahaRuntime();
  if (config['runtime'] === 'local_docker') return local;
  const apiUrl = String(config['api_url'] ?? '').trim().replace(/\/+$/, '');
  const webhookUrl = String(config['webhook_url'] ?? '').trim();
  if (apiUrl && legacyApiKey && webhookUrl) return { apiUrl, apiKey: legacyApiKey, webhookUrl };
  return local;
}

export class WahaApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function baseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

async function request<T>(
  refs: Pick<WahaRefs, 'apiUrl' | 'apiKey'>,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(`${baseUrl(refs.apiUrl)}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Api-Key': refs.apiKey,
        ...(init.headers ?? {}),
      },
    });
    const responseText = await response.text();
    let body: unknown = null;
    try { body = responseText ? JSON.parse(responseText) : null; }
    catch { body = responseText; }
    if (!response.ok) {
      const errorBody = body && typeof body === 'object' ? body as Record<string, unknown> : null;
      const detail = errorBody?.['message'] ?? errorBody?.['error'] ?? responseText ?? `HTTP ${response.status}`;
      throw new WahaApiError(`WAHA: ${String(detail)}`, response.status);
    }
    return body as T;
  } catch (error) {
    if (error instanceof WahaApiError) throw error;
    if ((error as Error).name === 'AbortError') throw new Error('WAHA não respondeu em 20 segundos.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getWahaSession(refs: WahaRefs): Promise<WahaSession | null> {
  try {
    return await request<WahaSession>(refs, `/api/sessions/${encodeURIComponent(refs.session)}`);
  } catch (error) {
    if (error instanceof WahaApiError && error.status === 404) return null;
    throw error;
  }
}

export async function ensureWahaSession(
  refs: WahaRefs,
  webhookUrl: string,
  webhookSecret: string,
): Promise<WahaSession> {
  let session = await getWahaSession(refs);
  const existingConfig = session && typeof session['config'] === 'object' && session['config'] !== null
    ? session['config'] as Record<string, unknown>
    : null;
  const payload = {
    name: refs.session,
    config: {
      metadata: { connection: refs.session.replace(/^iastudio-/, '') },
      client: { deviceName: 'IA Studio', browserName: 'Chrome' },
      ignore: { status: true, groups: true, channels: true, broadcast: true },
      // A WAHA cria sessões NOWEB com Store desligado por padrão. LID→telefone
      // depende desse Store, então novas sessões já nascem preparadas. Sessões
      // existentes preservam a configuração atual: alterar Store após o QR pode
      // perder histórico e só acontece pelo fluxo explícito de recriação.
      ...(!session
        ? { noweb: { store: { enabled: true, fullSync: true } } }
        : existingConfig?.['noweb'] && typeof existingConfig['noweb'] === 'object'
          ? { noweb: existingConfig['noweb'] }
          : {}),
      webhooks: [{
        url: webhookUrl,
        // message.any inclui mensagens recebidas e também as enviadas pelo
        // aparelho conectado. O external_id deduplica o eco da própria API.
        events: ['message.any', 'message.reaction', 'message.ack', 'session.status'],
        hmac: webhookSecret ? { key: webhookSecret } : undefined,
        retries: { policy: 'constant', attempts: 5, delaySeconds: 2 },
      }],
    },
  };
  if (!session) {
    session = await request<WahaSession>(refs, '/api/sessions', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        start: true,
      }),
    });
  } else {
    // PUT é idempotente e atualiza também sessões criadas por releases
    // anteriores, que ouviam apenas `message` e perdiam envios do celular.
    session = await request<WahaSession>(refs, `/api/sessions/${encodeURIComponent(refs.session)}`, {
      method: 'PUT', body: JSON.stringify(payload),
    });
  }
  if (session.status === 'STOPPED' || session.status === 'FAILED') {
    await startWahaSession(refs);
    session = (await getWahaSession(refs)) ?? session;
  }
  return session;
}

/** Remove apenas a sessão WAHA indicada; WAHA também apaga os dados locais dela. */
export async function deleteWahaSession(refs: WahaRefs): Promise<void> {
  try {
    await request<void>(refs, `/api/sessions/${encodeURIComponent(refs.session)}`, { method: 'DELETE' });
  } catch (error) {
    if (error instanceof WahaApiError && error.status === 404) return;
    throw error;
  }
}

export function startWahaSession(refs: WahaRefs): Promise<WahaSession> {
  return request<WahaSession>(refs, `/api/sessions/${encodeURIComponent(refs.session)}/start`, { method: 'POST' });
}

export function restartWahaSession(refs: WahaRefs): Promise<WahaSession> {
  return request<WahaSession>(refs, `/api/sessions/${encodeURIComponent(refs.session)}/restart`, { method: 'POST' });
}

export async function logoutWahaSession(refs: WahaRefs): Promise<void> {
  await request<void>(refs, `/api/sessions/${encodeURIComponent(refs.session)}/logout`, { method: 'POST' });
}

export async function stopWahaSession(refs: WahaRefs): Promise<void> {
  await request<void>(refs, `/api/sessions/${encodeURIComponent(refs.session)}/stop`, { method: 'POST' });
}

export function getWahaQr(refs: WahaRefs): Promise<WahaQr> {
  return request<WahaQr>(refs, `/api/${encodeURIComponent(refs.session)}/auth/qr?format=image`);
}

export function getWahaMe(refs: WahaRefs): Promise<{ id?: string; pushName?: string }> {
  return request<{ id?: string; pushName?: string }>(refs, `/api/sessions/${encodeURIComponent(refs.session)}/me`);
}

export function normalizeWahaChatId(value: string): string {
  const input = value.trim();
  if (/^\d+(?:-\d+)?@g\.us$/i.test(input)) return input.toLowerCase();
  const jid = input.match(/^(\d+)(?::\d+)?@(c\.us|s\.whatsapp\.net|lid)$/i);
  if (jid) return `${jid[1]}@${jid[2].toLowerCase() === 's.whatsapp.net' ? 'c.us' : jid[2].toLowerCase()}`;
  return `${input.replace(/\D/g, '')}@c.us`;
}

function wahaGroup(row: Record<string, unknown>): { id: string; name: string } | null {
  const raw = row.id ?? row.groupId;
  const id = typeof raw === 'string' ? raw : raw && typeof raw === 'object'
    ? String((raw as Record<string, unknown>)._serialized ?? '') : '';
  if (!/^\d+(?:-\d+)?@g\.us$/i.test(id)) return null;
  return { id: id.toLowerCase(), name: String(row.name ?? row.subject ?? id) };
}

async function listWahaGroupPages(refs: WahaRefs, source: 'groups' | 'chats/overview') {
  const groups: Array<{ id: string; name: string }> = [];
  const seen = new Set<string>();
  for (let offset = 0; offset < 10000; offset += 100) {
    const rows = await request<Array<Record<string, unknown>>>(refs,
      `/api/${encodeURIComponent(refs.session)}/${source}?limit=100&offset=${offset}${source === 'groups' ? '&exclude=participants&sortBy=id&sortOrder=asc' : ''}`);
    if (!Array.isArray(rows)) throw new Error('WAHA retornou uma lista de grupos inválida.');
    const signature = JSON.stringify(rows.map((r) => r.id));
    if (seen.has(signature) && rows.length) throw new Error('WAHA repetiu a página de grupos.');
    seen.add(signature);
    for (const row of rows) {
      const group = wahaGroup(row);
      if (group) groups.push(group);
    }
    if (rows.length < 100) return [...new Map(groups.map((g) => [g.id, g])).values()];
  }
  throw new Error('Limite de grupos WAHA atingido.');
}

export async function listWahaGroups(refs: WahaRefs) {
  let primaryError: unknown;
  try {
    const groups = await listWahaGroupPages(refs, 'groups');
    if (groups.length) return groups;
  } catch (error) { primaryError = error; }
  try {
    const groups = await listWahaGroupPages(refs, 'chats/overview');
    if (groups.length || !primaryError) return groups;
  } catch (error) {
    throw await wahaGroupListingError(refs, primaryError, error);
  }
  throw await wahaGroupListingError(refs, primaryError, null);
}

function wahaFailureReason(error: unknown): string {
  if (!error) return 'sem grupos';
  if (error instanceof WahaApiError) {
    if (/rate.?overlimit|rate.?limit/i.test(error.message) || error.status === 429) return 'limite de consultas (HTTP ' + error.status + ')';
    const hints: Record<number, string> = {
      401: 'credencial recusada', 403: 'acesso recusado', 404: 'rota ou sessão não encontrada',
      500: 'erro interno do WAHA', 501: 'operação não suportada', 503: 'WAHA indisponível',
    };
    return (hints[error.status] ?? 'falha na API') + ' (HTTP ' + error.status + ')';
  }
  return error instanceof Error && error.message.includes('20 segundos')
    ? 'tempo de resposta excedido' : 'falha de comunicação ou resposta inválida';
}

export class WahaGroupListingError extends Error {}

async function wahaGroupListingError(refs: WahaRefs, groupsError: unknown, chatsError: unknown) {
  const session = await getWahaSession(refs).catch(() => null);
  const config = session?.config as Record<string, unknown> | undefined;
  const noweb = config?.noweb as Record<string, unknown> | undefined;
  const store = noweb?.store as Record<string, unknown> | undefined;
  const storeState = typeof store?.enabled === 'boolean' ? (store.enabled ? 'ativo' : 'desativado') : 'não informado';
  const state = session?.status === 'WORKING' || session?.status === 'STOPPED' || session?.status === 'FAILED'
    || session?.status === 'SCAN_QR_CODE' || session?.status === 'STARTING' ? session.status : 'não confirmado';
  return new WahaGroupListingError('Falha ao localizar grupos. Grupos: ' + wahaFailureReason(groupsError) +
    '; chats: ' + wahaFailureReason(chatsError) + '. Sessão: ' + state + '; Store NOWEB: ' + storeState +
    '. Tente atualizar grupos pelo WAHA ou use o convite do grupo.');
}

/** Atualização explícita, pois o WAHA pode limitar consultas frequentes ao WhatsApp. */
export async function refreshWahaGroups(refs: WahaRefs) {
  try {
    await request<unknown>(refs, '/api/' + encodeURIComponent(refs.session) + '/groups/refresh', { method: 'POST' });
  } catch (error) {
    throw new WahaGroupListingError('Não foi possível atualizar grupos no WAHA: ' + wahaFailureReason(error) + '.');
  }
  return listWahaGroups(refs);
}

/** Consulta o convite sem entrar no grupo. O envio de teste confirma a entrega na sessão. */
export async function resolveWahaGroupInvite(refs: WahaRefs, code: string) {
  if (!/^[A-Za-z0-9_-]{10,100}$/.test(code)) throw new Error('Convite de grupo inválido.');
  const info = await request<Record<string, unknown>>(refs,
    `/api/${encodeURIComponent(refs.session)}/groups/join-info?code=${encodeURIComponent(code)}`);
  const group = wahaGroup(info);
  if (!group) throw new Error('WAHA não identificou o grupo pelo convite.');
  return group;
}

export async function getWahaGroup(refs: WahaRefs, id: string) {
  if (!/^\d+(?:-\d+)?@g\.us$/i.test(id)) throw new Error('ID de grupo inválido.');
  const member = await request<Record<string, unknown>>(refs,
    `/api/${encodeURIComponent(refs.session)}/groups/${encodeURIComponent(id)}`);
  const confirmed = wahaGroup(member);
  if (!confirmed || confirmed.id !== id.toLowerCase()) throw new Error('O grupo não foi confirmado nesta sessão.');
  return confirmed;
}

export function wahaChatIdFromMessageId(messageId: string): string | null {
  const match = messageId.match(/(?:true|false)_([^_]+@(?:c\.us|s\.whatsapp\.net|lid))_/i);
  return match ? normalizeWahaChatId(match[1]) : null;
}

// Resolve um @lid em telefone real (@c.us). Endpoints oficiais da WAHA (doc
// how-to/contacts): primeiro o dedicado `/api/{session}/lids/{lid}` que mapeia
// LID→pn direto; se falhar, tenta `/api/contacts?contactId=&session=` que é o
// endpoint oficial de "obter contato" (NOTA: `session` vai como QUERY, não como
// path — a versão antiga usava `/api/{session}/contacts/{chatId}`, que não é a
// forma documentada e por isso dava 404 e nunca resolvia).
export async function getWahaPhoneByLid(refs: WahaRefs, lid: string): Promise<string | null> {
  const address = normalizeWahaChatId(lid);
  if (!address.endsWith('@lid')) return address.replace(/\D/g, '') || null;
  // 1) /lids/{address} dedicado.
  try {
    const result = await request<{ pn?: unknown }>(
      refs,
      `/api/${encodeURIComponent(refs.session)}/lids/${encodeURIComponent(address)}`,
    );
    const pn = typeof result?.pn === 'string' ? normalizeWahaChatId(result.pn) : '';
    if (pn.endsWith('@c.us')) return pn.replace(/\D/g, '');
  } catch (error) {
    if (!(error instanceof WahaApiError) || error.status !== 404) throw error;
  }
  // 2) /api/contacts?contactId=&session= — o payload do contato traz `number`.
  try {
    const contact = await request<{ number?: unknown; id?: unknown }>(
      refs,
      `/api/contacts?contactId=${encodeURIComponent(address)}&session=${encodeURIComponent(refs.session)}`,
    );
    const direct = typeof contact?.number === 'string' ? contact.number.replace(/\D/g, '') : '';
    if (direct && direct.length >= 10 && direct.length <= 15) return direct;
  } catch (error) {
    if (!(error instanceof WahaApiError) || error.status !== 404) throw error;
  }
  return null;
}

export async function getWahaContactName(refs: WahaRefs, chatId: string): Promise<string | null> {
  const contactId = normalizeWahaChatId(chatId);
  try {
    const contact = await request<{ name?: unknown; pushname?: unknown; shortName?: unknown }>(
      refs,
      `/api/contacts?contactId=${encodeURIComponent(contactId)}&session=${encodeURIComponent(refs.session)}`,
    );
    for (const value of [contact?.name, contact?.pushname, contact?.shortName]) {
      if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 255);
    }
    return null;
  } catch (error) {
    if (error instanceof WahaApiError && error.status === 404) return null;
    throw error;
  }
}

// Lista TODOS os mapeamentos LID→pn da sessão, em lote, paginado. Documentado
// em how-to/contacts: `GET /api/{session}/lids?limit=&offset=`. Muito mais eficiente
// que uma chamada por chat quando a gente precisa curar o histórico. Devolve os
// mapeamentos onde `pn` foi resolvido pela WAHA.
export async function listWahaLidMappings(refs: WahaRefs): Promise<Array<{ lid: string; pn: string }>> {
  const PAGE = 500;
  const out: Array<{ lid: string; pn: string }> = [];
  let offset = 0;
  // guarda contra loop infinito em caso de a WAHA responder sempre a mesma página
  for (let safety = 0; safety < 1000; safety++) {
    const page = await request<Array<{ lid?: unknown; pn?: unknown }>>(
      refs,
      `/api/${encodeURIComponent(refs.session)}/lids?limit=${PAGE}&offset=${offset}`,
    );
    if (!Array.isArray(page) || page.length === 0) break;
    for (const row of page) {
      const lid = typeof row?.lid === 'string' ? normalizeWahaChatId(row.lid) : '';
      const pn = typeof row?.pn === 'string' ? normalizeWahaChatId(row.pn) : '';
      if (lid.endsWith('@lid') && pn.endsWith('@c.us')) {
        out.push({ lid, pn });
      }
    }
    if (page.length < PAGE) break;
    offset += PAGE;
  }
  return out;
}

// Diz se o Store do NOWEB está habilitado numa sessão. Sem Store, os endpoints
// de Lids e de Contacts não funcionam — a resolução LID→telefone é inatingível.
// Documentado em engines/noweb/.
export function isWahaStoreEnabled(session: WahaSession | null): boolean {
  if (!session) return false;
  const config = (session as unknown as Record<string, unknown>).config;
  const noweb = config && typeof config === 'object' ? (config as Record<string, unknown>).noweb : null;
  const store = noweb && typeof noweb === 'object' ? (noweb as Record<string, unknown>).store : null;
  const enabled = store && typeof store === 'object' ? (store as Record<string, unknown>).enabled : null;
  return enabled === true;
}

function responseMessageId(response: Record<string, unknown> | null): string | null {
  if (!response || typeof response !== 'object') return null;
  const direct = response['id'];
  if (typeof direct === 'string' || typeof direct === 'number') return String(direct) || null;
  const directRecord = direct && typeof direct === 'object' ? direct as Record<string, unknown> : undefined;
  const nested = response['_data'] as Record<string, unknown> | undefined;
  const nestedId = nested?.['id'];
  if (typeof nestedId === 'string' || typeof nestedId === 'number') return String(nestedId) || null;
  const nestedRecord = nestedId && typeof nestedId === 'object' ? nestedId as Record<string, unknown> : undefined;
  const serialized = directRecord?.['_serialized'] ?? nestedRecord?.['_serialized'];
  return typeof serialized === 'string' && serialized ? serialized : null;
}

export async function sendWahaText(refs: WahaRefs, to: string, text: string): Promise<{ wamid: string | null }> {
  const response = await request<Record<string, unknown>>(refs, '/api/sendText', {
    method: 'POST',
    body: JSON.stringify({ session: refs.session, chatId: normalizeWahaChatId(to), text, linkPreview: true }),
  });
  return { wamid: responseMessageId(response) };
}

/** Envia o botão à sessão WAHA. A disponibilidade depende do motor e da versão. */
export async function sendWahaUrlButton(
  refs: WahaRefs, to: string, body: string, text: string, url: string,
): Promise<{ wamid: string | null }> {
  const response = await request<Record<string, unknown>>(refs, '/api/sendButtons', {
    method: 'POST',
    body: JSON.stringify({
      session: refs.session, chatId: normalizeWahaChatId(to), body,
      buttons: [{ type: 'url', text, url }],
    }),
  });
  return { wamid: responseMessageId(response) };
}

export async function sendWahaMedia(
  refs: WahaRefs,
  input: { to: string; kind: string; data?: string; url?: string; mimeType?: string; filename?: string; caption?: string },
): Promise<{ wamid: string | null }> {
  const endpoint: Record<string, string> = {
    image: 'sendImage', audio: 'sendVoice', video: 'sendVideo', document: 'sendFile',
  };
  const path = endpoint[input.kind];
  if (!path || (!input.data && !input.url)) throw new Error('Mídia WAHA sem dados ou URL.');
  if (!input.to.replace(/\D/g, '')) throw new Error('Destino da mídia WAHA inválido.');
  const dataUri = input.data?.match(/^data:([^;]+);base64,(.+)$/s);
  const defaultMime: Record<string, string> = {
    image: 'image/jpeg', audio: 'audio/ogg; codecs=opus', video: 'video/mp4', document: 'application/octet-stream',
  };
  const payload: Record<string, unknown> = {
    session: refs.session,
    chatId: normalizeWahaChatId(input.to),
    file: {
      mimetype: input.mimeType ?? dataUri?.[1] ?? defaultMime[input.kind],
      data: dataUri?.[2] ?? input.data,
      url: input.url,
      filename: input.filename,
    },
    caption: input.caption,
  };
  if (input.kind === 'audio' || input.kind === 'video') payload['convert'] = true;
  const response = await request<Record<string, unknown>>(refs, `/api/${path}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return { wamid: responseMessageId(response) };
}

export async function markWahaRead(refs: WahaRefs, messageId: string, typing = false): Promise<void> {
  const match = messageId.match(/([0-9]+@(?:c\.us|lid))/);
  if (!match) return;
  const id = match[1];
  await request<void>(refs, '/api/sendSeen', {
    method: 'POST', body: JSON.stringify({ session: refs.session, chatId: id }),
  });
  if (typing) {
    await request<void>(refs, '/api/startTyping', {
      method: 'POST', body: JSON.stringify({ session: refs.session, chatId: id }),
    });
  }
}

export function encodeWahaMediaRef(chatId: string, messageId: string): string {
  return Buffer.from(JSON.stringify({ chatId, messageId }), 'utf8').toString('base64url');
}

function decodeWahaMediaRef(value: string): WahaMediaRef {
  if (!value || value.length > 4096) throw new Error('Referência de mídia WAHA inválida.');
  let parsed: unknown;
  try { parsed = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')); }
  catch { throw new Error('Referência de mídia WAHA inválida.'); }
  const record = parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : {};
  const chatId = typeof record['chatId'] === 'string' ? record['chatId'] : '';
  const messageId = typeof record['messageId'] === 'string' ? record['messageId'] : '';
  if (!chatId || !messageId || chatId.length > 200 || messageId.length > 300) {
    throw new Error('Referência de mídia WAHA inválida.');
  }
  return { chatId, messageId };
}

async function limitedMediaBody(response: Response): Promise<Buffer> {
  if (!response.body) throw new Error('WAHA disponibilizou uma mídia vazia.');
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_MEDIA_BYTES) {
      await reader.cancel();
      throw new Error('Mídia WAHA excede o limite de 32 MB.');
    }
    chunks.push(Buffer.from(value));
  }
  if (!size) throw new Error('WAHA disponibilizou uma mídia vazia.');
  return Buffer.concat(chunks, size);
}

/**
 * Consome o arquivo que a WAHA disponibiliza diretamente no webhook.
 * Usa apenas /api/files/ no host da WAHA configurado; nunca acessa um
 * domínio/porta escolhido pelo evento (proteção contra SSRF).
 */
export async function downloadWahaWebhookFile(
  refs: WahaRefs,
  mediaUrl: string,
): Promise<{ data: Buffer; contentType: string }> {
  const source = new URL(mediaUrl, `${baseUrl(refs.apiUrl)}/`);
  if (!source.pathname.startsWith('/api/files/')) {
    throw new Error('URL de mídia WAHA fora do caminho permitido.');
  }
  const target = `${baseUrl(refs.apiUrl)}${source.pathname}${source.search}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(target, {
      redirect: 'error',
      signal: controller.signal,
      headers: { 'X-Api-Key': refs.apiKey, Accept: '*/*' },
    });
    if (!response.ok) throw new Error(`WAHA: mídia do webhook HTTP ${response.status}.`);
    const declaredSize = Number(response.headers.get('content-length'));
    if (Number.isFinite(declaredSize) && declaredSize > MAX_MEDIA_BYTES) {
      throw new Error('Mídia WAHA excede o limite de 32 MB.');
    }
    return {
      data: await limitedMediaBody(response),
      contentType: response.headers.get('content-type') || 'application/octet-stream',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function downloadWahaMedia(
  refs: WahaRefs,
  encodedRef: string,
): Promise<{ data: Buffer; contentType: string }> {
  const mediaRef = decodeWahaMediaRef(encodedRef);
  const result = await request<{ media?: { url?: unknown; mimetype?: unknown; error?: unknown } }>(
    refs,
    `/api/${encodeURIComponent(refs.session)}/chats/${encodeURIComponent(mediaRef.chatId)}/messages/${encodeURIComponent(mediaRef.messageId)}?downloadMedia=true`,
  );
  if (!result.media || result.media.error || typeof result.media.url !== 'string') {
    throw new Error('WAHA não conseguiu preparar a mídia desta mensagem.');
  }
  const source = new URL(result.media.url, `${baseUrl(refs.apiUrl)}/`);
  if (!source.pathname.startsWith('/api/files/')) throw new Error('Referência de mídia WAHA inválida.');
  // A WAHA pode publicar media.url como localhost. Mantemos apenas o caminho
  // assinado pelo webhook e fazemos o download pela api_url configurada.
  const target = `${baseUrl(refs.apiUrl)}${source.pathname}${source.search}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(target, {
      redirect: 'error', signal: controller.signal, headers: { 'X-Api-Key': refs.apiKey, Accept: '*/*' },
    });
    if (!response.ok) throw new Error(`WAHA: falha ao baixar mídia (HTTP ${response.status}).`);
    const declaredSize = Number(response.headers.get('content-length'));
    if (Number.isFinite(declaredSize) && declaredSize > MAX_MEDIA_BYTES) {
      throw new Error('Mídia WAHA excede o limite de 32 MB.');
    }
    return {
      data: await limitedMediaBody(response),
      contentType: typeof result.media.mimetype === 'string' && result.media.mimetype
        ? result.media.mimetype
        : response.headers.get('content-type') ?? 'application/octet-stream',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function verifyWahaHmac(raw: Buffer | string, header: string | undefined, secret: string): boolean {
  if (!header || !secret) return false;
  const digest = createHmac('sha512', secret).update(raw).digest();
  const provided = header.replace(/^sha512=/i, '').trim();
  const candidates = [Buffer.from(provided, 'hex'), Buffer.from(provided, 'base64')];
  return candidates.some((candidate) => candidate.length === digest.length && timingSafeEqual(candidate, digest));
}
