export function presenceCopy(activity) {
  if (activity === 'recording_audio') return 'Cliente está gravando um áudio…';
  if (activity === 'recording_video') return 'Cliente está gravando um vídeo…';
  return 'Cliente está digitando…';
}

export function labelForConversation(conversation) {
  if (conversation.customerDisplayName) return conversation.customerDisplayName;
  return conversation.businessContact?.displayName ?? 'Cliente em identificação';
}

export function messageId() {
  return globalThis.crypto?.randomUUID?.() ?? `ystudio-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function mergeMessages(current, incoming) {
  const byId = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => byId.set(message.id, message));
  return [...byId.values()].sort((a, b) => Number(a.serverSequence) - Number(b.serverSequence));
}

export function receiptMark(message) {
  if (message.senderKind !== 'BUSINESS') return null;
  const receipt = message.receipts?.find((item) => item.participantKind === 'CUSTOMER');
  if (receipt?.readAt) return { label: 'Lida pelo cliente', color: '#42ff7a', glyph: '✓✓' };
  if (receipt?.deliveredAt) return { label: 'Entregue ao cliente', color: '#d3d8e2', glyph: '✓✓' };
  return { label: 'Enviada ao ConnectChat', color: '#d3d8e2', glyph: '✓' };
}

export function attachmentKind(file) {
  if (file.type.startsWith('image/')) return 'IMAGE';
  if (file.type.startsWith('audio/')) return 'AUDIO';
  if (file.type.startsWith('video/')) return 'VIDEO';
  return 'DOCUMENT';
}

export function attachmentLabel(attachment) {
  return attachment.kind === 'AUDIO'
    ? 'Áudio'
    : attachment.kind === 'VIDEO'
      ? 'Vídeo'
      : attachment.kind === 'IMAGE'
        ? 'Imagem'
        : 'Documento';
}
