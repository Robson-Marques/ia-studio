// Visão de IA/atendimento por conversa — o que a Nete fez nesta conversa.
// Read-only. Reaproveita a leitura dos dois canais no mesmo controller.
import api, { extractErrorMessage } from '../lib/api';

async function fetchJson(url) {
  try {
    const { data } = await api.get(url);
    return data ?? null;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Não foi possível carregar a visão da IA'));
  }
}

export function getAiViewForConnectchat(conversationId) {
  return fetchJson(`/ai/conversations/connectchat/${encodeURIComponent(conversationId)}`);
}

export function getAiViewForWhatsapp(chatId) {
  return fetchJson(`/ai/conversations/whatsapp/${encodeURIComponent(chatId)}`);
}
