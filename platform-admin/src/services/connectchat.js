import api, { extractErrorMessage } from '../lib/api';

export async function getConnectchatAgentBinding() {
  try {
    const { data } = await api.get('/ai/connectchat/agent');
    return data;
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível carregar o agente do ConnectChat')); }
}

export async function setConnectchatAgentBinding(agentId, enabled, includeTicketHistory = true) {
  try {
    const { data } = await api.put('/ai/connectchat/agent', { agentId: agentId || null, enabled: !!enabled, includeTicketHistory: !!includeTicketHistory });
    return data;
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível vincular o assistente ao ConnectChat')); }
}

export async function previewConnectchatAgent(conversationId) {
  try {
    const { data } = await api.post(`/ai/connectchat/conversations/${conversationId}/preview`);
    return data;
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível testar o assistente nesta conversa')); }
}

export async function listConnectchatConversations() {
  try {
    const { data } = await api.get('/comm/connectchat/conversations');
    return Array.isArray(data) ? data : [];
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível carregar as conversas do ConnectChat')); }
}

export async function listConnectchatMessages(conversationId, afterSequence = '0') {
  try {
    const { data } = await api.get(`/comm/connectchat/conversations/${conversationId}/messages`, {
      params: { after_sequence: afterSequence, limit: 100 },
    });
    return Array.isArray(data) ? data : [];
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível carregar as mensagens')); }
}

export async function getConnectchatTyping(conversationId) {
  try {
    const { data } = await api.get(`/comm/connectchat/conversations/${conversationId}/typing`);
    return data ?? { customerTyping: false, businessTyping: false };
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível consultar a digitação do cliente')); }
}

export async function markConnectchatDelivered(conversationId, sequence) {
  try {
    await api.post(`/comm/connectchat/conversations/${conversationId}/receipts/delivered`, { sequence });
  } catch (err) {
    console.warn('Não foi possível confirmar a entrega no ConnectChat.', err);
  }
}

export async function sendConnectchatMessage(conversationId, body, clientMessageId) {
  try {
    const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/messages`, {
      body,
      clientMessageId,
    });
    return data;
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível enviar a mensagem')); }
}

// Enviar mídia por endereço público — o servidor baixa a URL e manda pela Central.
export async function sendConnectchatMediaUrl(conversationId, { kind, url, caption }) {
  try {
    const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/media-url`, { kind, url, caption: caption || undefined });
    return data;
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível enviar a mídia por endereço público')); }
}

export async function sendConnectchatAttachment(conversationId, file, attachmentKind, clientMessageId) {
  try {
    const form = new FormData();
    form.set('file', file, file.name || 'arquivo');
    form.set('attachmentKind', attachmentKind);
    form.set('clientMessageId', clientMessageId);
    const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/attachments`, form);
    return data;
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível enviar o anexo')); }
}

export async function getConnectchatAttachment(attachmentId) {
  try {
    const { data, headers } = await api.get(`/comm/connectchat/attachments/${attachmentId}/content`, { responseType: 'blob' });
    return { url: URL.createObjectURL(data), mimeType: headers['content-type'] || 'application/octet-stream' };
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível abrir o anexo')); }
}

export async function setConnectchatTyping(conversationId, status) {
  try {
    await api.post(`/comm/connectchat/conversations/${conversationId}/typing`, { status });
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível atualizar o estado de digitação')); }
}

export async function markConnectchatRead(conversationId, sequence) {
  try {
    await api.post(`/comm/connectchat/conversations/${conversationId}/receipts/read`, { sequence });
  } catch {
    // Recibo não pode impedir a leitura da conversa; o próximo polling repete.
  }
}

export async function requestConnectchatCustomerLink(conversationId, customerId) {
  try {
    const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/customer-link-requests`, { customerId });
    return data;
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível vincular o cliente')); }
}

export async function unlinkConnectchatCustomer(conversationId) {
  try {
    const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/customer-unlink`);
    return data;
  } catch (err) { throw new Error(extractErrorMessage(err, 'Não foi possível desvincular o cliente')); }
}

export async function completeConnectchatCustomerLink(conversationId, requestId) {
  try {
    const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/customer-link-requests/complete`, { requestId });
    return data;
  } catch (err) { throw new Error(extractErrorMessage(err, 'O cliente ainda não confirmou o vínculo')); }
}

/** Reinicia somente a memória/estado da Nete; não apaga mensagens do ConnectChat. */
export async function resetConnectchatAiContext(conversationId) {
  try {
    const { data } = await api.post(`/ai/connectchat/conversations/${conversationId}/reset-context`);
    return data;
  } catch (err) {
    throw new Error(extractErrorMessage(err, 'Não foi possível reiniciar o contexto da Nete'));
  }
}

// Atendimento (atribuição) das conversas do ConnectChat — espelha o WhatsApp.
export async function claimConnectchat(conversationId) {
  const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/claim`);
  return data;
}

export async function releaseConnectchat(conversationId) {
  const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/release`);
  return data;
}

export async function transferConnectchat(conversationId, target) {
  const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/transfer`, target);
  return data;
}

export async function closeConnectchatAttendance(conversationId) {
  const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/close`);
  return data;
}

export async function reopenConnectchatAttendance(conversationId) {
  const { data } = await api.post(`/comm/connectchat/conversations/${conversationId}/reopen`);
  return data;
}

// Histórico de atendimento da conversa (assumir/transferir/encerrar/reabrir).
export async function getConnectchatTimeline(conversationId) {
  try {
    const { data } = await api.get(`/comm/connectchat/conversations/${conversationId}/timeline`);
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}
