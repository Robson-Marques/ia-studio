import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, EmptyState, useToast } from '@/components/ds';
import { useAuth } from '../../context/AuthContext';
import {
  getChat, getChatCounts, getChatWindow, getWhatsappScope, listChats, listMessages, transferChat,
  listTemplates, markChatRead,
} from '../../services/whatsapp';
import ChatList, { ChatTabs } from './ChatList';
import ChatWindow from './ChatWindow';
import TransferModal from '../Conversas/TransferModal';
import TimelineModal from './TimelineModal';
import AiViewModal from '../Conversas/AiViewModal';

const POLL_MS = 5000; // realtime desta fase = polling 5s (sem WebSocket — ver README do módulo comm)

// Conversas WhatsApp — contact center: lista (abas por escopo) + janela da
// conversa + composer com janela de 24h + ações de atendimento.
// `embedded`/`selectedChatId`: quando o hub de Conversas usa esta tela como painel
// de detalhe (lista unificada à esquerda, no hub), escondemos a faixa de abas e a
// coluna de lista daqui e abrimos o chat que o hub pediu. Sem props, a tela é a de
// sempre (comportamento intacto).
export default function Conversas({ embedded = false, selectedChatId = null }) {
  const toast = useToast();
  const { user, me } = useAuth();
  const meId = me?.user?.id || user?.id || user?.sub || null;

  const [scope, setScope] = useState(null);
  const [tab, setTab] = useState('mine');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [chats, setChats] = useState([]);
  const [counts, setCounts] = useState({ mine: 0, unassigned: 0, team: 0, all: 0 });
  const [loadingList, setLoadingList] = useState(true);

  const [selected, setSelected] = useState(null); // chat aberto (objeto completo)
  const [messages, setMessages] = useState([]);
  const [windowInfo, setWindowInfo] = useState(null);
  const [templates, setTemplates] = useState([]);

  const [transferOpen, setTransferOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [aiViewOpen, setAiViewOpen] = useState(false);

  const selectedRef = useRef(null);
  selectedRef.current = selected;

  // Escopo (abas visiveis) + templates aprovados (composer fora da janela).
  useEffect(() => {
    getWhatsappScope()
      .then((s) => {
        setScope(s);
        if (!(s.view?.assigned || s.isSuper)) {
          if (s.view?.unassigned) setTab('unassigned');
          else if (s.view?.team) setTab('team');
          else if (s.view?.all) setTab('all');
        }
      })
      .catch((err) => toast.error(err.message));
    listTemplates().then(setTemplates).catch(() => setTemplates([]));
  }, []);

  const loadList = useCallback(async (silent = false) => {
    if (!silent) setLoadingList(true);
    try {
      const filters = { status: status || undefined, search: search || undefined };
      const [{ items }, tabCounts] = await Promise.all([
        listChats({ ...filters, tab, take: 100 }),
        getChatCounts(filters).catch(() => null), // badges — best-effort, nao trava a lista
      ]);
      setChats(items);
      if (tabCounts) setCounts(tabCounts);
    } catch (err) {
      if (!silent) toast.error(err.message);
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [tab, status, search]);

  const loadChat = useCallback(async (chatId, silent = false) => {
    try {
      const [chat, msgs, win] = await Promise.all([
        getChat(chatId),
        listMessages(chatId, { take: 100 }),
        getChatWindow(chatId),
      ]);
      setSelected(chat);
      setMessages(msgs);
      setWindowInfo(win);
    } catch (err) {
      if (!silent) toast.error(err.message);
    }
  }, []);

  useEffect(() => { loadList(); }, [loadList]);

  // Polling 5s: lista + conversa aberta (sem WebSocket nesta fase).
  useEffect(() => {
    const timer = setInterval(() => {
      loadList(true);
      const current = selectedRef.current;
      if (current) loadChat(current.id, true);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [loadList, loadChat]);

  async function handleSelect(chat) {
    await loadChat(chat.id);
    markChatRead(chat.id); // best-effort
  }

  // Modo embutido (hub): abre o chat que o hub selecionou na lista unificada.
  useEffect(() => {
    if (!embedded) return;
    if (!selectedChatId) { setSelected(null); setMessages([]); return; }
    if (selectedRef.current?.id === selectedChatId) return;
    loadChat(selectedChatId);
    markChatRead(selectedChatId);
  }, [embedded, selectedChatId, loadChat]);

  const refreshAll = useCallback(async () => {
    await loadList(true);
    const current = selectedRef.current;
    if (current) await loadChat(current.id, true);
  }, [loadList, loadChat]);

  return (
    <div
      className="flex flex-col overflow-hidden ap-glass-field"
      style={{ flex: 1, minHeight: 0 }}
    >
      {/* Faixa de abas de filtro — largura TOTAL, no topo da tela. Some no celular
          quando há conversa aberta (a lista também some ali). No hub (embedded), a
          faixa e a lista somem: quem lista é a lista unificada do hub. */}
      {!embedded && (
        <div
          className={`${selected ? 'hidden md:block' : 'block'} shrink-0`}
          style={{ padding: '10px 10px 0', borderBottom: '1px solid hsl(var(--border) / 0.4)' }}
        >
          <ChatTabs scope={scope} tab={tab} onTab={setTab} counts={counts} />
        </div>
      )}

      {/* Lista + conversa, lado a lado, abaixo da faixa. */}
      <div className="flex overflow-hidden" style={{ flex: 1, minHeight: 0 }}>
        {/* No celular, a lista dá lugar à conversa aberta. */}
        {!embedded && (
        <div
          className={`${selected ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 lg:w-96 shrink-0 min-h-0 ap-glass-soft`}
          style={{ borderRight: '1px solid hsl(var(--border) / 0.4)' }}
        >
        <ChatList
          scope={scope}
          tab={tab} onTab={setTab}
          status={status} onStatus={setStatus}
          search={search} onSearch={setSearch}
          chats={chats} loading={loadingList}
          counts={counts}
          selectedId={selected?.id}
          onSelect={handleSelect}
        />
        </div>
        )}

      {/* Janela */}
      <div className={`${selected ? 'flex' : 'hidden md:flex'} flex-col flex-1 min-w-0 min-h-0`}>
        {selected ? (
          <>
            {/* Voltar — só no celular, onde a lista some para dar lugar à conversa. */}
            <div
              className="md:hidden"
              style={{ borderBottom: '1px solid hsl(var(--border))', padding: '4px 8px' }}
            >
              <Button variant="ghost" size="sm" icon="arrow-left" onClick={() => setSelected(null)}>
                Todas as conversas
              </Button>
            </div>
            <ChatWindow
              chat={selected}
              messages={messages}
              windowInfo={windowInfo}
              templates={templates}
              scope={scope}
              meId={meId}
              onRefresh={refreshAll}
              onOpenTransfer={() => setTransferOpen(true)}
              onOpenTimeline={() => setTimelineOpen(true)}
              onOpenAiView={() => setAiViewOpen(true)}
              onSent={refreshAll}
            />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <EmptyState
              icon="message"
              title="Escolha uma conversa"
              description="Clique numa conversa da lista ao lado para começar a atender."
            />
          </div>
        )}
      </div>
      </div>

      {selected && (
        <TransferModal
          open={transferOpen}
          onClose={() => setTransferOpen(false)}
          onDone={() => { setTransferOpen(false); refreshAll(); }}
          onTransfer={(target) => transferChat(selected.id, target)}
        />
      )}
      {selected && (
        <>
          <TimelineModal open={timelineOpen} chat={selected} onClose={() => setTimelineOpen(false)} />
          <AiViewModal open={aiViewOpen} channel="whatsapp" conversationId={selected?.id} onClose={() => setAiViewOpen(false)} />
        </>
      )}
    </div>
  );
}
