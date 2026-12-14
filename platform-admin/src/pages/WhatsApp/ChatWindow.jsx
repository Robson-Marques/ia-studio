import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Badge, Button, IconButton, Avatar, ConfirmDialog, useToast } from '@/components/ds';
import { usePermissions } from '../../hooks/usePermissions';
import {
  claimChat, releaseChat, closeChat, reopenChat, unlinkCustomer,
} from '../../services/whatsapp';
import { ATTENDANCE_STATUS } from './whatsapp.constants';
import { contactInitials, formatPhoneOrId } from '../../lib/contact-format';
import MessageComposer from './MessageComposer';
import { statusToTone } from '../../lib/tone';
import Bubble from './chat/Bubble';

// WhatsApp/ChatWindow — a conversa aberta. Migrada pro DS na v0.10.9,
// desmembrada na v0.13.31: StatusTicks, ChatMedia e Bubble foram pra
// `chat/` (uma pergunta por arquivo).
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
  const subTel = chat.contact_name ? telExibido : '';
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
        style={{ padding: '10px 14px', borderBottom: '1px solid hsl(var(--border) / 0.4)' }}
      >
        <Avatar initials={contactInitials(chat.contact_name, chat.phone)} size="sm" alt="" />

        <div className="min-w-0 flex-1">
          <p style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }} className="truncate">
            {nome}
          </p>
          <p style={{ fontSize: 11, margin: 0, color: 'hsl(var(--muted-foreground))' }}>
            {subTel ? `${subTel} · ` : ''}
            {chat.current_handler_name ? `atendido por ${chat.current_handler_name}` : 'ninguém atendendo'}
          </p>
          {chat.linked_customer_name && (
            <p style={{ fontSize: 11, margin: 0 }} className="flex flex-wrap items-center gap-1.5">
              <span style={{ color: 'hsl(var(--card-foreground))' }}>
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
