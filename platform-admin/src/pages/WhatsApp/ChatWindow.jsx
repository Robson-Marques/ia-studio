import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Badge, Button, IconButton, Avatar, ConfirmDialog, useToast, Spinner, DSIcon } from '@/components/ds';
import { usePermissions } from '../../hooks/usePermissions';
import {
  claimChat, releaseChat, closeChat, reopenChat, downloadChatMedia, unlinkCustomer,
} from '../../services/whatsapp';
import { ATTENDANCE_STATUS, contactInitials, formatPhoneOrId } from './whatsapp.constants';
import MessageComposer from './MessageComposer';
import AudioPlayer from './AudioPlayer';
import PdfThumbnail from './PdfThumbnail';
import VideoPlayer from './VideoPlayer';
import { statusToTone } from '../../lib/tone';

// WhatsApp/ChatWindow — a conversa aberta. Migrada pro DS na v0.10.9.
//
// **As cores da CONVERSA ficaram fixas, de propósito** — balão verde à direita,
// branco à esquerda, fundo bege, tique azul de "lido". Não é sobra do padrão
// antigo: é a convenção do WhatsApp, e o atendente passa o dia olhando o aplicativo
// de verdade. Tematizar o balão faria a mesma mensagem ter cor diferente aqui e
// lá, e o ganho seria só coerência interna.
// O que FOI tematizado é tudo em volta — cabeçalho, ações, situação, avatar —,
// que é interface do painel, não do WhatsApp.
// Consequência conhecida: no tema escuro a área da conversa continua clara. Está
// registrado na dívida técnica para o Robson decidir (imitar o WhatsApp escuro ou
// tematizar o balão).

// Tiques de status — sempre sobre balão claro, por isso a cor é fixa.
function StatusTicks({ status }) {
  if (status === 'read') return <DSIcon name="check-double" size="sm" style={{ color: '#53bdeb' }} />;
  if (status === 'delivered') return <DSIcon name="check-double" size="sm" style={{ color: '#8696a0' }} />;
  if (status === 'sent') return <DSIcon name="check" size="sm" style={{ color: '#8696a0' }} />;
  if (status === 'failed') return <DSIcon name="alert-triangle" size="sm" style={{ color: '#dc2626' }} />;
  return <DSIcon name="clock" size="sm" style={{ color: '#8696a0' }} />;
}

// Mídia da Central: baixa sob demanda pelo proxy autenticado do backend.
function ChatMedia({ chatId, message }) {
  const toast = useToast();
  const media = message.media || {};
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [pageCount, setPageCount] = useState(null);
  const targetRef = useRef(null);
  // WAHA nem sempre envia filename/mimetype no eco ou no recebimento.
  // Não exigir metadados para baixar documentos visíveis: detectar o PDF
  // pelo cabeçalho do próprio arquivo, nos dois sentidos da conversa.
  const filenameHint = String(media.filename || message.content || '').trim();
  const isDocument = message.type === 'document'
    || String(media.mime_type || '').toLowerCase().includes('pdf')
    || /\.pdf(?:$|[?#\s])/i.test(filenameHint);

  useEffect(() => () => {
    if (data?.src) URL.revokeObjectURL(data.src);
  }, [data?.src]);

  async function load() {
    if (!media.media_id || loading || data) return;
    setLoading(true);
    setError(null);
    setPageCount(null);
    try {
      const blob = await downloadChatMedia(chatId, media.media_id);
      // PDFs às vezes são servidos como octet-stream; verificar os bytes antes
      // de corrigir o MIME para que o visualizador nativo possa renderizar.
      const signature = isDocument ? await blob.slice(0, 5).text() : '';
      const pdf = signature === '%PDF-';
      // WAHA pode devolver vídeos com application/octet-stream. O navegador
      // precisa do MIME correto para extrair o quadro da miniatura e reproduzir.
      let displayBlob = pdf && blob.type.split(';')[0] !== 'application/pdf'
        ? new Blob([blob], { type: 'application/pdf' })
        : blob;
      if (message.type === 'video' && !displayBlob.type.startsWith('video/')) {
        const head = new Uint8Array(await displayBlob.slice(0, 16).arrayBuffer());
        const isMp4 = head.length >= 8 && String.fromCharCode(...head.slice(4, 8)) === 'ftyp';
        const isWebm = head.length >= 4
          && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
        const hintedMime = String(media.mime_type || '').split(';')[0].trim().toLowerCase();
        const videoMime = isMp4 ? 'video/mp4'
          : isWebm ? 'video/webm'
          : hintedMime.startsWith('video/') ? hintedMime : '';
        if (videoMime) displayBlob = new Blob([displayBlob], { type: videoMime });
      }
      setData({ src: URL.createObjectURL(displayBlob), mime: displayBlob.type, file: displayBlob });
    } catch (err) {
      setError(err.message);
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  // Imagens, áudios, vídeos e PDFs visíveis carregam automaticamente.
// Vídeos só são baixados ao entrar no viewport (miniatura sob demanda),
// evitando transferir a conversa inteira em segundo plano.
  useEffect(() => {
    if (data || loading || error || !media.media_id || !(['image', 'sticker', 'audio', 'video'].includes(message.type) || isDocument)) return undefined;
    const element = targetRef.current;
    if (!element) return undefined;
    if (typeof IntersectionObserver === 'undefined') { load(); return undefined; }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        load();
      }
    }, { rootMargin: '120px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, [chatId, media.media_id, message.type, isDocument, data, loading, error]); // eslint-disable-line react-hooks/exhaustive-deps

  const NOME_TIPO = { image: 'imagem', audio: 'áudio', video: 'vídeo' };

  if (!data) {
    return (
      <button
        ref={targetRef}
        type="button"
        onClick={load}
        disabled={loading}
        className="inline-flex items-center gap-1.5"
        style={{ fontSize: 12, color: '#027eb5', minHeight: 32, background: 'none', border: 0, padding: 0, font: 'inherit', textDecoration: 'underline', cursor: 'pointer' }}
      >
        {loading ? <Spinner size="sm" /> : <DSIcon name="download" size="sm" />}
        {error ? 'Tentar novamente' : message.media_state === 'UNAVAILABLE' ? 'Tentar carregar mídia indisponível' : `Carregar ${NOME_TIPO[message.type] || 'arquivo'}`}
      </button>
    );
  }

  const mime = data.mime || media.mime_type || '';
  if (message.type === 'image' || message.type === 'sticker' || mime.startsWith('image/')) {
    return <img src={data.src} alt="Imagem recebida na conversa" className="rounded-lg max-w-full max-h-64" />;
  }
  if (message.type === 'audio' || mime.startsWith('audio/')) {
    // Player próprio: resolve a duração de opus/blob da Meta, que o <audio>
    // nativo não consegue. `light` = variante para balão claro.
    return <AudioPlayer src={data.src} />;
  }
  if (message.type === 'video' || mime.startsWith('video/')) {
    return <VideoPlayer src={data.src} mime={mime} filename={filenameHint || 'video.mp4'} />;
  }
  const filename = filenameHint || 'Documento';
  const isPdf = mime.split(';')[0].trim().toLowerCase() === 'application/pdf';
  return (
    <div className="w-[260px] max-w-full overflow-hidden rounded-lg border border-black/10 bg-white/80">
      {isPdf && <PdfThumbnail file={data.file} onPageCount={setPageCount} />}
      <div className="flex items-center gap-2 p-2.5">
        <DSIcon name="file-text" size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium" title={filename}>{filename}</div>
          <div className="text-[10px] text-[var(--su-text-secondary)]">
            {[
              pageCount ? `${pageCount} ${pageCount === 1 ? 'página' : 'páginas'}` : null,
              isPdf ? 'PDF' : (mime.split('/')[1] || 'arquivo').toUpperCase(),
              data.file?.size != null ? `${(data.file.size / (1024 * 1024)).toFixed(1).replace('.', ',')} MB` : null,
            ].filter(Boolean).join(' · ')}
          </div>
        </div>
        {isPdf && (
          <a href={data.src} target="_blank" rel="noreferrer" title="Abrir documento" aria-label={`Abrir ${filename}`} style={{ color: '#027eb5' }}>
            <DSIcon name="external-link" size="sm" />
          </a>
        )}
        <a
          href={data.src}
          download={filename}
          aria-label={`Baixar ${filename}`}
          title="Baixar documento"
          style={{ color: '#027eb5' }}
        >
          <DSIcon name="download" size="sm" />
        </a>
      </div>
    </div>
  );
}

function Bubble({ chatId, message, reactions }) {
  const outgoing = message.direction === 'OUTGOING';
  return (
    <div className={outgoing ? 'flex justify-end' : 'flex justify-start'}>
      <div
        className={`relative max-w-[80%] md:max-w-[65%] text-sm space-y-1 ${outgoing ? 'ap-glass-accent' : 'ap-glass'}`}
        style={{
          padding: 'var(--su-space-3)',
          borderRadius: 16,
          color: outgoing ? '#fff' : 'var(--su-text-primary)',
          marginBottom: reactions?.length ? 13 : 0,
        }}
      >
        {(message.media && (message.media.media_id || message.media.url)) && (
          message.media.media_id
            ? <ChatMedia chatId={chatId} message={message} />
            : (message.media.url && (
              <a
                href={message.media.url}
                target="_blank"
                rel="noreferrer"
                className="break-all"
                style={{ fontSize: 12, color: '#027eb5', textDecoration: 'underline' }}
              >
                {message.media.url}
              </a>
            ))
        )}
        {message.reply_to_message_id && <p className="text-xs opacity-70">↳ Resposta a {message.reply_to_from || 'outra mensagem'}</p>}
        {/* O nome do arquivo já está no cartão de documento: não repetir
            o mesmo título abaixo da miniatura. Legendas diferentes continuam. */}
        {message.content && !(message.type === 'document'
          && message.media?.filename
          && message.content.trim() === message.media.filename.trim()) && (
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        )}
        {message.type === 'reaction' && message.reaction_emoji && <p>{message.reaction_emoji} · reação a uma mensagem anterior</p>}
        {message.interactive_reply && <p className="text-xs">Opção: {message.interactive_reply.title || message.interactive_reply.id || 'resposta interativa'}{message.interactive_reply.description ? ` · ${message.interactive_reply.description}` : ''}</p>}
        {message.referral && <p className="text-xs">Origem: {message.referral.headline || message.referral.source_url || 'anúncio'}{!message.referral.source_id && ' · identificação de origem indisponível'}</p>}
        {message.template?.name && <p className="text-xs">Modelo: {message.template.name}</p>}
        {message.media_metadata && <p className="text-xs opacity-70">
          {[
            message.media_metadata.size_bytes != null ? `${Math.round(message.media_metadata.size_bytes / 1024)} KB` : null,
            message.media_metadata.width_px && message.media_metadata.height_px ? `${message.media_metadata.width_px}×${message.media_metadata.height_px}` : null,
            message.media_metadata.duration_ms != null ? `${Math.round(message.media_metadata.duration_ms / 1000)} s` : null,
          ].filter(Boolean).join(' · ')}
        </p>}
        {reactions?.length > 0 && <div
          aria-label={`Reações: ${reactions.join(' ')}`}
          className={`absolute -bottom-3 z-10 flex items-center gap-0.5 rounded-full border border-black/10 bg-white px-1.5 py-0.5 shadow-sm ${outgoing ? 'right-2' : 'left-2'}`}
          style={{ fontSize: 13, lineHeight: '16px', whiteSpace: 'nowrap' }}
        >
          {reactions.map((emoji, index) => <span key={index}>{emoji}</span>)}
        </div>}
        <div className="flex items-center gap-1 justify-end" style={{ fontSize: 10, color: outgoing ? 'rgba(255,255,255,.75)' : 'var(--su-text-muted)' }}>
          {message.type === 'template' && <span>(modelo)</span>}
          <span>{new Date(message.occurred_at || message.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
          {outgoing && <StatusTicks status={message.status} />}
        </div>
        {message.status === 'failed' && message.error_detail && (
          <p style={{ fontSize: 10, margin: 0, color: '#dc2626' }}>{message.error_detail}</p>
        )}
      </div>
    </div>
  );
}

export default function ChatWindow({
  chat, messages, windowInfo, templates, scope, meId,
  onRefresh, onOpenTransfer, onOpenTimeline, onOpenAiView, onSent,
}) {
  const toast = useToast();
  const { can } = usePermissions();
  const scrollRef = useRef(null);
  const contentRef = useRef(null);
  const pinnedRef = useRef(true);
  const userScrollRef = useRef(false);
  const frameRef = useRef(null);
  const lastChatRef = useRef(null);
  const lastMessageRef = useRef(null);
  const scrollToLatest = () => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  const scheduleBottom = () => {
    cancelAnimationFrame(frameRef.current);
    scrollToLatest();
    frameRef.current = requestAnimationFrame(() => {
      scrollToLatest();
      frameRef.current = requestAnimationFrame(scrollToLatest);
    });
  };
  const [acting, setActing] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  // Na abertura ou numa mensagem nova, acompanhar o final do histórico.
  // Não retirar o usuário do ponto onde ele está lendo mensagens antigas.
  useLayoutEffect(() => {
    const chatId = chat?.id ?? null;
    const lastId = messages[messages.length - 1]?.id ?? null;
    const changedChat = chatId !== lastChatRef.current;
    const appended = lastId && lastId !== lastMessageRef.current;
    if (changedChat || (appended && pinnedRef.current)) {
      pinnedRef.current = true;
      userScrollRef.current = false;
      scheduleBottom();
    }
    lastChatRef.current = chatId;
    lastMessageRef.current = lastId;
  }, [chat?.id, messages.length, messages[messages.length - 1]?.id]);

  // Depois da abertura, imagens e PDFs aumentam a altura do conteúdo.
  // Manter a última mensagem visível durante esse carregamento assíncrono.
  useEffect(() => {
    const content = contentRef.current;
    if (!content || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      if (pinnedRef.current) scheduleBottom();
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [chat?.id]);

  // Scroll disparado pelo navegador, imagens ou PDFs não é intenção do
  // atendente. Só deixa de acompanhar o final após interação humana real.
  function onChatScroll(event) {
    if (!userScrollRef.current) return;
    const el = event.currentTarget;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    userScrollRef.current = false;
  }

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  if (!chat) return null;
  const st = ATTENDANCE_STATUS[chat.attendance_status] || ATTENDANCE_STATUS.OPEN;
  const isMine = chat.current_handler_type === 'USER' && chat.current_handler_id === meId;
  const closed = chat.attendance_status === 'CLOSED';
  // Nome em cima, telefone embaixo — como o próprio WhatsApp mostra. Se não tem
  // nome, o telefone sobe para título e a linha de contexto fica só com quem
  // está atendendo. Nunca esconder o telefone: o operador precisa dele para
  // retornar o contato por outro canal.
  const telExibido = formatPhoneOrId(chat.phone);
  const nome = chat.contact_name || telExibido || 'não identificado';
  const subTel = chat.contact_name ? telExibido : ''; // sem duplicar quando o telefone já virou título
  const reactions = new Map();
  const knownMessageIds = new Set(messages.flatMap((m) => [m.remote_message_id, m.external_id].filter(Boolean)));
  for (const message of messages) {
    if (!message.reaction_emoji || !message.reaction_to_message_id) continue;
    const target = message.reaction_to_message_id;
    reactions.set(target, [...(reactions.get(target) || []), message.reaction_emoji]);
  }
  const visibleMessages = messages.filter((m) => m.type !== 'reaction' || !knownMessageIds.has(m.reaction_to_message_id));
  const messageDate = (m) => {
    const date = new Date(m.occurred_at || m.created_at);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  async function run(fn, okMsg) {
    setActing(true);
    try {
      await fn();
      if (okMsg) toast.success(okMsg);
      await onRefresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActing(false);
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div
        className="flex items-center gap-2 flex-wrap ap-glass-soft"
        style={{ padding: 'var(--su-space-3) var(--su-space-4)', borderBottom: '1px solid var(--su-border-subtle)' }}
      >
        <Avatar initials={contactInitials(chat.contact_name, chat.phone)} size="sm" alt="" />

        <div className="min-w-0 flex-1">
          <p style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'var(--su-text-primary)' }} className="truncate">
            {nome}
          </p>
          <p style={{ fontSize: 11, margin: 0, color: 'var(--su-text-muted)' }}>
            {subTel ? `${subTel} · ` : ''}
            {chat.current_handler_name ? `atendido por ${chat.current_handler_name}` : 'ninguém atendendo'}
          </p>
          {chat.linked_customer_name && (
            <p style={{ fontSize: 11, margin: 0 }} className="flex flex-wrap items-center gap-1.5">
              <span style={{ color: 'var(--su-text-body)' }}>
                Cliente: {chat.linked_customer_name}
                {chat.linked_customer_document ? ` (${chat.linked_customer_document})` : ''}
              </span>
            </p>
          )}
        </div>

        <Badge tone={statusToTone(st.variant)}>{st.label}</Badge>

        <div className="flex items-center gap-1">
          {!closed && !isMine && can('comm.whatsapp.claim') && (
            <Button
              variant="secondary" size="sm" icon="user-plus" disabled={acting}
              title="A conversa passa a ser sua — as respostas saem no seu nome"
              onClick={() => run(() => claimChat(chat.id), 'Conversa assumida.')}
            >
              Assumir
            </Button>
          )}
          {!closed && isMine && can('comm.whatsapp.claim') && (
            <Button
              variant="secondary" size="sm" icon="logout" disabled={acting}
              title="Devolve a conversa para quem estiver disponível (mantém equipe e fila)"
              onClick={() => run(() => releaseChat(chat.id), 'Conversa devolvida para o grupo.')}
            >
              Liberar
            </Button>
          )}
          {!closed && can('comm.whatsapp.transfer') && (
            <Button
              variant="secondary" size="sm" icon="arrow-right" disabled={acting}
              title="Passar para outra pessoa, fila ou equipe"
              onClick={onOpenTransfer}
            >
              Transferir
            </Button>
          )}
          {!closed && can('comm.whatsapp.close') && (
            <Button
              variant="secondary" size="sm" icon="check" disabled={acting}
              title="Encerra o atendimento. Se o cliente escrever de novo, a conversa reabre sozinha."
              onClick={() => setConfirmClose(true)}
            >
              Encerrar
            </Button>
          )}
          {closed && can('comm.whatsapp.close') && (
            <Button
              variant="secondary" size="sm" icon="refresh" disabled={acting}
              title="Voltar a atender esta conversa"
              onClick={() => run(() => reopenChat(chat.id), 'Conversa reaberta.')}
            >
              Reabrir
            </Button>
          )}
          {chat.linked_customer_name && can('comm.whatsapp.claim') && (
            <Button
              variant="secondary" size="sm" disabled={acting}
              title="Desfazer o vínculo deste WhatsApp com o cadastro do cliente"
              onClick={() => run(() => unlinkCustomer(chat.id), 'Vínculo desfeito.')}
            >
              Desvincular cliente
            </Button>
          )}
          {onOpenAiView && (
            <IconButton
              icon="bot"
              aria-label="Ver o que a Nete fez nesta conversa"
              title="O que a Nete fez nesta conversa (visão da IA)"
              onClick={onOpenAiView}
            />
          )}
          <IconButton
            icon="history"
            aria-label="Ver o histórico de atendimento"
            title="Quem assumiu, transferiu e encerrou esta conversa"
            onClick={onOpenTimeline}
          />
        </div>
      </div>

      {/* Área da conversa — fundo do WhatsApp, mantido de propósito (ver o
          comentário no topo do arquivo). */}
      <div
        ref={scrollRef}
        onScroll={onChatScroll}
        onWheel={() => { userScrollRef.current = true; }}
        onTouchMove={() => { userScrollRef.current = true; }}
        onKeyDown={(event) => {
          if (['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' '].includes(event.key)) {
            userScrollRef.current = true;
          }
        }}
        className="flex-1 min-h-0 overflow-y-auto px-3 py-3"
        style={{
          // Liquid Glass: o papel de parede bege do WhatsApp (#efeae2 + textura)
          // vira transparente para o campo escuro refratado da tela aparecer. As
          // bolhas seguem no verde/branco do WhatsApp (decisão: chrome em vidro,
          // bolhas WhatsApp).
          background: 'transparent',
        }}
      >
        <div ref={contentRef} className="space-y-2">
          {visibleMessages.map((m, index) => {
            const date = messageDate(m);
            const showDate = date && (index === 0 || date !== messageDate(visibleMessages[index - 1]));
            return (
              <React.Fragment key={m.id}>
                {showDate && (
                  <div className="flex justify-center py-2">
                    <span className="rounded-lg bg-white/95 px-3 py-1.5 text-xs font-medium shadow-sm" style={{ color: '#54656f' }}>
                      {date}
                    </span>
                  </div>
                )}
                <Bubble chatId={chat.id} message={m} reactions={reactions.get(m.remote_message_id) || reactions.get(m.external_id) || []} />
              </React.Fragment>
            );
          })}
          {messages.length === 0 && (
            <p className="text-center py-8" style={{ fontSize: 12, color: '#667781' }}>
              Nenhuma mensagem nesta conversa ainda.
            </p>
          )}
        </div>
      </div>

      <MessageComposer chat={chat} windowInfo={windowInfo} templates={templates} scope={scope} onSent={onSent} />

      <ConfirmDialog
        open={confirmClose}
        danger
        loading={acting}
        title="Encerrar conversa"
        message="Encerrar o atendimento? A conversa sai das listas ativas. Se o cliente mandar mensagem de novo, ela reabre sozinha e volta para o grupo."
        confirmLabel="Encerrar"
        onClose={() => setConfirmClose(false)}
        onConfirm={() => run(() => closeChat(chat.id), 'Conversa encerrada.').then(() => setConfirmClose(false))}
      />
    </div>
  );
}
