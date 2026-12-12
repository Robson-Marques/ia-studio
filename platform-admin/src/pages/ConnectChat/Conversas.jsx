import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, Badge, Button, ConfirmDialog, EmptyState, Field, IconButton, Input, Modal, Select, useToast } from '@/components/ds';
import { claimConnectchat, closeConnectchatAttendance, getConnectchatAttachment, getConnectchatTyping, listConnectchatConversations, listConnectchatMessages, markConnectchatDelivered, markConnectchatRead, releaseConnectchat, reopenConnectchatAttendance, resetConnectchatAiContext, sendConnectchatAttachment, sendConnectchatMediaUrl, sendConnectchatMessage, setConnectchatTyping, transferConnectchat, unlinkConnectchatCustomer } from '../../services/connectchat';
import { usePermissions } from '../../hooks/usePermissions';
import { useAuth } from '../../context/AuthContext';
import AudioPlayer from '../WhatsApp/AudioPlayer';
import TransferModal from '../WhatsApp/TransferModal';
import TimelineModal from './TimelineModal';
import AiViewModal from '../Conversas/AiViewModal';

const POLL_MS = 5000;
const TYPING_POLL_MS = 1500;

function presenceCopy(activity) {
  if (activity === 'recording_audio') return 'Cliente está gravando um áudio…';
  if (activity === 'recording_video') return 'Cliente está gravando um vídeo…';
  return 'Cliente está digitando…';
}

function labelForConversation(conversation) {
  if (conversation.customerDisplayName) return conversation.customerDisplayName;
  return conversation.businessContact?.displayName ?? 'Cliente em identificação';
}

function messageId() {
  return globalThis.crypto?.randomUUID?.() ?? `ystudio-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function mergeMessages(current, incoming) {
  const byId = new Map(current.map((message) => [message.id, message]));
  incoming.forEach((message) => byId.set(message.id, message));
  return [...byId.values()].sort((a, b) => Number(a.serverSequence) - Number(b.serverSequence));
}

function receiptMark(message) {
  if (message.senderKind !== 'BUSINESS') return null;
  const receipt = message.receipts?.find((item) => item.participantKind === 'CUSTOMER');
  if (receipt?.readAt) return { label: 'Lida pelo cliente', color: '#42ff7a', glyph: '✓✓' };
  if (receipt?.deliveredAt) return { label: 'Entregue ao cliente', color: '#d3d8e2', glyph: '✓✓' };
  return { label: 'Enviada ao ConnectChat', color: '#d3d8e2', glyph: '✓' };
}

function attachmentKind(file) {
  if (file.type.startsWith('image/')) return 'IMAGE';
  if (file.type.startsWith('audio/')) return 'AUDIO';
  if (file.type.startsWith('video/')) return 'VIDEO';
  return 'DOCUMENT';
}

function attachmentLabel(attachment) {
  return attachment.kind === 'AUDIO' ? 'Áudio' : attachment.kind === 'VIDEO' ? 'Vídeo' : attachment.kind === 'IMAGE' ? 'Imagem' : 'Documento';
}

function MessageAttachment({ attachment }) {
  const [asset, setAsset] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    let url = '';
    getConnectchatAttachment(attachment.id)
      .then((content) => {
        url = content.url;
        if (alive) setAsset(content);
        else URL.revokeObjectURL(content.url);
      })
      .catch((err) => { if (alive) setError(err.message); });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [attachment.id]);

  if (error) return <p style={{ margin: 'var(--su-space-2) 0 0', fontSize: 12, color: 'var(--su-text-muted)' }}>Não foi possível abrir {attachmentLabel(attachment).toLowerCase()}.</p>;
  if (!asset) return <p style={{ margin: 'var(--su-space-2) 0 0', fontSize: 12, color: 'var(--su-text-muted)' }}>Carregando {attachmentLabel(attachment).toLowerCase()}…</p>;
  if (attachment.kind === 'IMAGE') return <img src={asset.url} alt={attachment.originalName} style={{ display: 'block', maxWidth: '100%', maxHeight: 320, marginTop: 'var(--su-space-2)', borderRadius: 'var(--su-radius-sm)' }} />;
  if (attachment.kind === 'VIDEO') return <video src={asset.url} controls playsInline preload="metadata" style={{ display: 'block', width: '100%', maxHeight: 360, marginTop: 'var(--su-space-2)', borderRadius: 'var(--su-radius-sm)', background: 'var(--su-surface-overlay)' }} />;
  if (attachment.kind === 'AUDIO') return <div style={{ marginTop: 'var(--su-space-2)' }}><AudioPlayer src={asset.url} /></div>;
  return <a href={asset.url} download={attachment.originalName} style={{ display: 'block', marginTop: 'var(--su-space-2)', color: 'inherit', fontSize: 13, fontWeight: 700 }}>📎 {attachment.originalName}</a>;
}

// `embedded`/`selectedConversationId`: quando o hub de Conversas usa esta tela como
// painel de detalhe (lista unificada à esquerda), escondemos a lista daqui e abrimos
// a conversa que o hub pediu. Sem props, a tela é a de sempre (comportamento intacto).
export default function ConnectchatConversas({ embedded = false, selectedConversationId = null }) {
  const toast = useToast();
  const { can } = usePermissions();
  const canLinkCustomer = can('comm.connectchat.link.customer');
  const canWriteChat = can('comm.connectchat.write');
  const canResetNete = can('ai.agents.write');
  const { user, me } = useAuth();
  const meId = me?.user?.id || user?.id || user?.sub || null;
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendingAttachment, setSendingAttachment] = useState(false);
  const [resettingNete, setResettingNete] = useState(false);
  const [unlinkingCustomer, setUnlinkingCustomer] = useState(false);
  const [confirmUnlinkCustomer, setConfirmUnlinkCustomer] = useState(false);
  const [customerActivity, setCustomerActivity] = useState(null);
  const [acting, setActing] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [confirmCloseAtt, setConfirmCloseAtt] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [aiViewOpen, setAiViewOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [media, setMedia] = useState({ kind: 'IMAGE', url: '', caption: '' });
  const [sendingMedia, setSendingMedia] = useState(false);
  const selectedRef = useRef(null);
  const messagesRef = useRef([]);
  const typingTimerRef = useRef(null);
  const typingHeartbeatRef = useRef(null);
  const typingConversationRef = useRef(null);
  const attachmentInputRef = useRef(null);
  // Compositor cresce com o texto até um teto (igual ao WhatsApp/MessageComposer).
  const composerRef = useRef(null);
  const growComposer = () => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 170)}px`;
  };
  const resetComposer = () => { if (composerRef.current) composerRef.current.style.height = 'auto'; };
  selectedRef.current = selected;
  messagesRef.current = messages;

  const loadConversations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const items = await listConnectchatConversations();
      setConversations(items);
      const current = selectedRef.current;
      if (current && !items.some((item) => item.id === current.id)) {
        setSelected(null);
        setMessages([]);
      } else if (current) {
        setSelected(items.find((item) => item.id === current.id) ?? current);
      }
    } catch (error) {
      if (!silent) toast.error(error.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [toast]);

  const loadMessages = useCallback(async (conversation, initial = false, silent = false) => {
    try {
      const lastKnown = messagesRef.current.at(-1)?.serverSequence ?? '0';
      const afterSequence = initial ? '0' : (BigInt(lastKnown) > 100n ? (BigInt(lastKnown) - 100n).toString() : '0');
      const incoming = await listConnectchatMessages(conversation.id, afterSequence);
      if (selectedRef.current?.id !== conversation.id) return;
      setMessages((current) => mergeMessages(initial ? [] : current, incoming));
      const lastSequence = incoming.at(-1)?.serverSequence ?? (initial ? undefined : afterSequence);
      if (lastSequence && lastSequence !== '0' && canWriteChat) {
        void markConnectchatDelivered(conversation.id, lastSequence).then(() => markConnectchatRead(conversation.id, lastSequence));
      }
    } catch (error) {
      if (!silent) toast.error(error.message);
    }
  }, [canWriteChat, toast]);

  useEffect(() => { loadConversations(); }, [loadConversations]);

  useEffect(() => {
    const timer = setInterval(() => {
      loadConversations(true);
      const current = selectedRef.current;
      if (current) loadMessages(current, false, true);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [loadConversations, loadMessages]);

  useEffect(() => {
    if (!selected?.id) {
      setCustomerActivity(null);
      return undefined;
    }
    let active = true;
    const refresh = async () => {
      try {
        const presence = await getConnectchatTyping(selected.id);
        if (active) setCustomerActivity(presence.customerTyping ? (presence.customerActivity || 'typing') : null);
      } catch (error) {
        console.warn('Não foi possível consultar a digitação do cliente no ConnectChat.', error);
        if (active) setCustomerActivity(null);
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), TYPING_POLL_MS);
    return () => { active = false; clearInterval(timer); };
  }, [selected?.id]);

  function stopTyping(conversationId = typingConversationRef.current) {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = null;
    if (typingHeartbeatRef.current) clearInterval(typingHeartbeatRef.current);
    typingHeartbeatRef.current = null;
    if (!conversationId) return;
    typingConversationRef.current = null;
    void setConnectchatTyping(conversationId, 'stopped').catch(() => undefined);
  }

  function scheduleTyping() {
    const conversation = selectedRef.current;
    if (!conversation) return;
    if (typingConversationRef.current && typingConversationRef.current !== conversation.id) stopTyping(typingConversationRef.current);
    if (!typingConversationRef.current) {
      typingConversationRef.current = conversation.id;
      void setConnectchatTyping(conversation.id, 'started').catch(() => undefined);
      typingHeartbeatRef.current = setInterval(() => {
        if (typingConversationRef.current === conversation.id) void setConnectchatTyping(conversation.id, 'started').catch(() => undefined);
      }, 1_000);
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => stopTyping(conversation.id), 2_500);
  }

  useEffect(() => () => {
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (typingHeartbeatRef.current) clearInterval(typingHeartbeatRef.current);
    const conversationId = typingConversationRef.current;
    if (conversationId) void setConnectchatTyping(conversationId, 'stopped').catch(() => undefined);
  }, []);

  async function selectConversation(conversation) {
    stopTyping();
    setSelected(conversation);
    setMessages([]);
    setCustomerActivity(null);
    await loadMessages(conversation, true);
  }

  // Modo embutido (hub): abre a conversa que o hub selecionou na lista unificada.
  useEffect(() => {
    if (!embedded) return;
    if (!selectedConversationId) { setSelected(null); setMessages([]); return; }
    if (selectedRef.current?.id === selectedConversationId) return;
    const found = conversations.find((c) => c.id === selectedConversationId);
    if (found) void selectConversation(found);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embedded, selectedConversationId, conversations]);

  // Ações de atendimento (assumir/liberar/transferir/encerrar/reabrir). Cada endpoint
  // devolve o novo estado; atualizamos a conversa aberta e recarregamos a lista.
  async function runAttendance(action, okMsg) {
    const current = selectedRef.current;
    if (!current) return;
    setActing(true);
    try {
      const state = await action(current.id);
      setSelected((s) => (s && s.id === current.id ? { ...s, attendance: state } : s));
      toast.success(okMsg);
      await loadConversations(true);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActing(false);
    }
  }

  async function resetNete() {
    if (!selected || resettingNete) return;
    if (!window.confirm('Limpar esta conversa no IA Studio e reiniciar a Nete? A conversa aparecerá vazia aqui e a próxima mensagem iniciará uma nova interação. O histórico original do ConnectChat não será alterado.')) return;
    setResettingNete(true);
    try {
      await resetConnectchatAiContext(selected.id);
      setMessages([]);
      messagesRef.current = [];
      setText('');
      resetComposer();
      toast.success('Conversa local limpa e contexto da Nete reiniciado.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setResettingNete(false);
    }
  }

  async function send() {
    const body = text.trim();
    if (!body || !selected) return;
    stopTyping(selected.id);
    setSending(true);
    const stableClientMessageId = messageId();
    try {
      const sent = await sendConnectchatMessage(selected.id, body, stableClientMessageId);
      setMessages((current) => mergeMessages(current, [sent]));
      setText('');
      resetComposer();
      await loadConversations(true);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSending(false);
    }
  }

  async function sendAttachment(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selected) return;
    if (file.size > 100 * 1024 * 1024) {
      toast.error('O arquivo pode ter no máximo 100 MB.');
      return;
    }
    stopTyping(selected.id);
    setSendingAttachment(true);
    try {
      const sent = await sendConnectchatAttachment(selected.id, file, attachmentKind(file), messageId());
      setMessages((current) => mergeMessages(current, [sent]));
      await loadConversations(true);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSendingAttachment(false);
    }
  }

  async function unlinkCustomer() {
    if (!selected) return;
    setUnlinkingCustomer(true);
    try {
      await unlinkConnectchatCustomer(selected.id);
      stopTyping(selected.id);
      setConfirmUnlinkCustomer(false);
      await loadConversations(true);
      toast.success('Cliente desvinculado. O histórico da conversa foi mantido.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUnlinkingCustomer(false);
    }
  }

  return (
    <div className="flex overflow-hidden ap-glass-field" style={{ flex: 1, minHeight: 0 }}>
      {!embedded && (
      <aside className={`${selected ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-96 shrink-0 min-h-0 ap-glass-soft`} style={{ borderRight: '1px solid var(--su-border-subtle)' }}>
        <div style={{ padding: 'var(--su-space-4)', borderBottom: '1px solid var(--su-border-default)' }}>
          <h1 style={{ margin: 0, fontSize: 16, color: 'var(--su-text-primary)' }}>Conversas internas</h1>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--su-text-muted)' }}>ConnectChat</p>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading ? <p style={{ padding: 'var(--su-space-4)', color: 'var(--su-text-muted)' }}>Carregando conversas…</p> : null}
          {!loading && conversations.length === 0 ? (
            <EmptyState icon="message" title="Nenhuma conversa" description="Quando um cliente iniciar o atendimento no ConnectChat, ela aparecerá aqui." />
          ) : conversations.map((conversation) => (
            <button
              key={conversation.id}
              type="button"
              onClick={() => selectConversation(conversation)}
              className="w-full text-left"
              style={{ padding: 'var(--su-space-3) var(--su-space-4)', borderBottom: '1px solid var(--su-border-subtle)', background: selected?.id === conversation.id ? 'var(--su-action-tint)' : 'transparent' }}
            >
              <div className="flex items-center justify-between gap-2">
                <strong style={{ fontSize: 13, color: 'var(--su-text-primary)' }}>{labelForConversation(conversation)}</strong>
                <Badge tone={conversation.status === 'OPEN' ? 'success' : 'neutral'}>{conversation.status === 'OPEN' ? 'Aberta' : 'Encerrada'}</Badge>
              </div>
              <span style={{ display: 'block', marginTop: 4, fontSize: 11, color: 'var(--su-text-muted)' }}>Atividade #{conversation.lastSequence}</span>
            </button>
          ))}
        </div>
      </aside>
      )}

      <main className={`${selected ? 'flex' : 'hidden md:flex'} flex-col flex-1 min-w-0 min-h-0`}>
        {selected ? (
          <>
            <header className="flex items-center justify-between gap-3 ap-glass-soft" style={{ padding: 'var(--su-space-3) var(--su-space-4)', borderBottom: '1px solid var(--su-border-subtle)' }}>
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar initials={(labelForConversation(selected).trim().slice(0, 2) || '?').toUpperCase()} size="sm" alt="" />
                <div className="min-w-0">
                  <strong style={{ color: 'var(--su-text-primary)' }}>{labelForConversation(selected)}</strong>
                  <span style={{ display: 'block', fontSize: 11, color: 'var(--su-text-muted)' }}>
                    {selected.businessContact?.status === 'CUSTOMER'
                      ? `Conta ConnectChat: ${selected.businessContact?.displayName ?? 'não informada'}`
                      : 'Cliente em identificação'}
                  </span>
                  {selected.businessContact?.status === 'CUSTOMER' ? <span style={{ display: 'block', marginTop: 2, fontSize: 11, color: 'var(--su-text-muted)' }}>Cliente vinculado</span> : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {(() => {
                  const att = selected.attendance || {};
                  const closedAtt = att.attendance_status === 'CLOSED';
                  const mineAtt = att.current_handler_type === 'USER' && att.current_handler_id === meId;
                  const otherHuman = att.current_handler_type === 'USER' && !mineAtt;
                  return (
                    <>
                      <Badge tone={closedAtt ? 'neutral' : (mineAtt ? 'success' : 'info')}>
                        {closedAtt ? 'Encerrada' : (mineAtt ? 'Em andamento' : (otherHuman ? 'Com outro atendente' : 'Aguardando'))}
                      </Badge>
                      {canWriteChat && !closedAtt && !mineAtt && <Button variant="secondary" size="sm" icon="user-plus" disabled={acting} title="A conversa passa a ser sua — as respostas saem no seu nome" onClick={() => runAttendance(claimConnectchat, 'Conversa assumida.')}>Assumir</Button>}
                      {canWriteChat && !closedAtt && mineAtt && <Button variant="secondary" size="sm" icon="logout" disabled={acting} title="Devolve a conversa para quem estiver disponível (mantém equipe e fila)" onClick={() => runAttendance(releaseConnectchat, 'Conversa devolvida para o grupo.')}>Liberar</Button>}
                      {canWriteChat && !closedAtt && <Button variant="secondary" size="sm" icon="arrow-right" disabled={acting} title="Passar para outra pessoa, fila ou equipe" onClick={() => setTransferOpen(true)}>Transferir</Button>}
                      {canWriteChat && !closedAtt && <Button variant="secondary" size="sm" icon="check" disabled={acting} title="Encerra o atendimento. Se o cliente escrever de novo, a conversa reabre sozinha." onClick={() => setConfirmCloseAtt(true)}>Encerrar</Button>}
                      {canWriteChat && closedAtt && <Button variant="secondary" size="sm" icon="refresh" disabled={acting} title="Voltar a atender esta conversa" onClick={() => runAttendance(reopenConnectchatAttendance, 'Conversa reaberta.')}>Reabrir</Button>}
                      <IconButton icon="bot" aria-label="Ver o que a Nete fez nesta conversa" title="O que a Nete fez nesta conversa (visão da IA)" onClick={() => setAiViewOpen(true)} />
                      <IconButton icon="history" aria-label="Ver o histórico de atendimento" title="Quem assumiu, transferiu e encerrou esta conversa" onClick={() => setTimelineOpen(true)} />
                    </>
                  );
                })()}
                {selected.businessContact?.status === 'CUSTOMER' && canLinkCustomer ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={unlinkingCustomer}
                    title="Retira o cadastro deste contato sem apagar o histórico da conversa"
                    onClick={() => setConfirmUnlinkCustomer(true)}
                  >
                    Desvincular cliente
                  </Button>
                ) : null}
                {canResetNete ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={resettingNete}
                    title="Apaga a memória local desta conversa para a Nete começar o diagnóstico do zero"
                    onClick={resetNete}
                  >
                    Limpar conversa local
                  </Button>
                ) : null}
                <div className="md:hidden"><Button variant="ghost" size="sm" onClick={() => setSelected(null)}>Voltar</Button></div>
              </div>
            </header>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2" style={{ padding: 'var(--su-space-4)', background: 'transparent' }}>
              {messages.length === 0 ? <EmptyState icon="message" title="Sem mensagens" description="Ainda não há mensagens para mostrar nesta conversa." /> : messages.map((message) => {
                const outgoing = message.senderKind === 'BUSINESS';
                const receipt = receiptMark(message);
                return (
                  <div key={message.id} className={`flex ${outgoing ? 'justify-end' : 'justify-start'}`}>
                    <div className={outgoing ? 'ap-glass-accent' : 'ap-glass'} style={{ maxWidth: '80%', padding: 'var(--su-space-3)', borderRadius: 16, color: outgoing ? '#fff' : 'var(--su-text-primary)' }}>
                      {message.body ? <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 14 }}>{message.body}</p> : null}
                      {message.attachments?.map((attachment) => <MessageAttachment key={attachment.id} attachment={attachment} />)}
                      <span style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 4, marginTop: 4, fontSize: 10, opacity: 0.82 }}>
                        <time>{new Date(message.createdAt).toLocaleString('pt-BR')}</time>
                        {receipt ? <span aria-label={receipt.label} title={receipt.label} style={{ color: receipt.color, fontSize: 12, fontWeight: 800, letterSpacing: -2, textShadow: receipt.label === 'Lida pelo cliente' ? '0 0 8px rgba(66, 255, 122, .45)' : undefined }}>{receipt.glyph}</span> : null}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            {selected.status === 'OPEN' && can('comm.connectchat.write') ? (
              /* Composer PADRÃO do WhatsApp — UM container com borderTop simples e
                 fundo de surface-overlay. Antes estava com `ap-glass-soft` + hairline,
                 que desenhava uma segunda linha em cima da borderTop e cortava a
                 barra. Igual ao WhatsApp, sem efeito glass sobreposto. */
              <div
                className="shrink-0 space-y-2"
                style={{
                  padding: 'var(--su-space-2) var(--su-space-3)',
                  borderTop: '1px solid var(--su-border-default)',
                  background: 'var(--su-surface-overlay)',
                  paddingBottom: 'calc(var(--su-space-2) + env(safe-area-inset-bottom, 0px))',
                }}
              >
                {customerActivity ? <p style={{ margin: 0, color: 'var(--su-text-muted)', fontSize: 12 }}>{presenceCopy(customerActivity)}</p> : null}
                <div className="flex items-end gap-1.5">
                  <input ref={attachmentInputRef} type="file" accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" hidden onChange={sendAttachment} />
                  <IconButton icon="plus" aria-label="Anexar" title="Anexar imagem, foto ou arquivo" disabled={sending || sendingAttachment} onClick={() => attachmentInputRef.current?.click()} />
                  <textarea ref={composerRef} className="su-textarea" value={text} rows={1} onChange={(event) => { const value = event.target.value; setText(value); growComposer(); if (value.trim()) scheduleTyping(); else stopTyping(selected.id); }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(); } }} placeholder="Mensagem" disabled={sending || sendingAttachment} style={{ flex: 1, resize: 'none', minHeight: 38, maxHeight: 170 }} />
                  <button type="button" onClick={send} disabled={!text.trim() || sending || sendingAttachment} title="Enviar" aria-label="Enviar mensagem" className="flex items-center justify-center shrink-0" style={{ width: 36, height: 36, borderRadius: '50%', border: 0, cursor: 'pointer', background: '#25d366', color: '#fff', opacity: (!text.trim() || sending || sendingAttachment) ? 0.5 : 1 }}>
                    {sending ? <span className="su-spinner" aria-hidden="true" /> : (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 4L3 11l7 3 3 7 7-17z" /><path d="M20 4l-10 10" /></svg>
                    )}
                  </button>
                </div>
                <Button variant="ghost" size="sm" icon="external-link" disabled={sending || sendingAttachment} onClick={() => setMediaOpen(true)}>
                  Enviar mídia por endereço público
                </Button>
              </div>
            ) : (
              <p style={{ margin: 0, padding: 'var(--su-space-3)', textAlign: 'center', color: 'var(--su-text-muted)', borderTop: '1px solid var(--su-border-default)' }}>{selected.status === 'CLOSED' ? 'Esta conversa foi encerrada no ConnectChat.' : 'Você não tem permissão para responder.'}</p>
            )}
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center"><EmptyState icon="message" title="Escolha uma conversa" description="Selecione uma conversa do ConnectChat para atender." /></div>
        )}
      </main>
      <ConfirmDialog
        open={confirmUnlinkCustomer}
        loading={unlinkingCustomer}
        title="Desvincular cliente"
        message={`Desvincular ${selected ? labelForConversation(selected) : 'este cliente'}? A Nete deixará de usar o cadastro atual e pedirá uma nova identificação quando necessário. O histórico da conversa será mantido.`}
        confirmLabel="Desvincular"
        onClose={() => { if (!unlinkingCustomer) setConfirmUnlinkCustomer(false); }}
        onConfirm={unlinkCustomer}
      />
      <ConfirmDialog
        open={confirmCloseAtt}
        loading={acting}
        title="Encerrar atendimento"
        message="Encerra o atendimento desta conversa. Ela sai das listas ativas; se o cliente escrever de novo, você pode reabrir."
        confirmLabel="Encerrar"
        onClose={() => { if (!acting) setConfirmCloseAtt(false); }}
        onConfirm={async () => { await runAttendance(closeConnectchatAttendance, 'Atendimento encerrado.'); setConfirmCloseAtt(false); }}
      />
      <TransferModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        onDone={async () => { setTransferOpen(false); await loadConversations(true); }}
        onTransfer={(target) => transferConnectchat(selectedRef.current.id, { type: target.type, id: target.id })}
      />
      <TimelineModal open={timelineOpen} conversation={selected} onClose={() => setTimelineOpen(false)} />
      <AiViewModal open={aiViewOpen} channel="connectchat" conversationId={selected?.id} onClose={() => setAiViewOpen(false)} />
      <Modal
        open={mediaOpen}
        onClose={sendingMedia ? undefined : () => setMediaOpen(false)}
        title="Enviar mídia por endereço público"
        maxWidth={520}
        footer={<>
          <Button variant="secondary" disabled={sendingMedia} onClick={() => setMediaOpen(false)}>Cancelar</Button>
          <Button variant="primary" loading={sendingMedia} onClick={async () => {
            if (!media.url.trim()) { toast.error('Informe o endereço público da mídia.'); return; }
            if (!selectedRef.current) return;
            setSendingMedia(true);
            try {
              await sendConnectchatMediaUrl(selectedRef.current.id, { kind: media.kind, url: media.url.trim(), caption: media.caption || undefined });
              setMedia({ kind: 'IMAGE', url: '', caption: '' });
              setMediaOpen(false);
              toast.success('Mídia enviada.');
            } catch (e) { toast.error(e.message || 'Não deu para enviar.'); }
            finally { setSendingMedia(false); }
          }}>Enviar</Button>
        </>}
      >
        <div className="space-y-3">
          <Field label="Tipo" required>
            <Select value={media.kind} onChange={(e) => setMedia((m) => ({ ...m, kind: e.target.value }))}>
              <option value="IMAGE">Imagem</option>
              <option value="AUDIO">Áudio</option>
              <option value="VIDEO">Vídeo</option>
              <option value="DOCUMENT">Arquivo</option>
            </Select>
          </Field>
          <Field label="Endereço da mídia" required hint="O servidor baixa a mídia desse endereço e envia pelo ConnectChat.">
            <Input value={media.url} onChange={(e) => setMedia((m) => ({ ...m, url: e.target.value }))} placeholder="https://…" />
          </Field>
          <Field label="Legenda">
            <Input value={media.caption} onChange={(e) => setMedia((m) => ({ ...m, caption: e.target.value }))} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
