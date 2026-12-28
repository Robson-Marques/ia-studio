import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Avatar, Badge, EmptyState, Spinner } from '@/components/ds';
import { usePermissions } from '../../hooks/usePermissions';
import { useAuth } from '../../context/AuthContext';
import { listChats } from '../../services/whatsapp';
import { formatPhoneOrId, contactInitials } from '../../lib/contact-format';
import { listConnectchatConversations } from '../../services/connectchat';
import WhatsappConversas from '../WhatsApp/Conversas';
import ConnectchatConversas from '../ConnectChat/Conversas';

const WHATSAPP_VIEW_PERMS = [
  'comm.whatsapp.view.assigned',
  'comm.whatsapp.view.unassigned',
  'comm.whatsapp.view.team',
  'comm.whatsapp.view.all',
];
const POLL_MS = 5000;

// Conversas — hub unificado (etapa 1b). UMA lista só, interleaved, com selo de
// canal; ao abrir, reaproveita a tela do canal em modo embutido (só o detalhe).
// A atividade do ConnectChat inclui a última mensagem e a alteração de atendimento.
function ccLabel(c) {
  return c.customerDisplayName || c.businessContact?.displayName || 'Cliente em identificação';
}
function timeOf(value) {
  const ms = value ? new Date(value).getTime() : 0;
  return Number.isFinite(ms) ? ms : 0;
}
function timeLabel(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

// Filtros gerais da lista unificada (valem para os dois canais, pelo estado de
// atendimento que o backend anexa a cada conversa). "IA" = conduzida pela IA
// (handler BOT no WhatsApp; no ConnectChat, conversa aberta sem atendente humano).
const FILTERS = [
  { id: 'todas', label: 'Todas' },
  { id: 'minhas', label: 'Minhas' },
  { id: 'aguardando', label: 'Aguardando' },
  { id: 'ia', label: 'IA' },
];

// Um lugar só para a regra de cada filtro — serve tanto para filtrar a lista
// quanto para contar quantas conversas caem em cada aba (o badge).
function matchFilter(it, filter, meId) {
  if (filter === 'minhas') return it.handlerType === 'USER' && it.handlerId === meId;
  if (filter === 'aguardando') return it.status !== 'CLOSED' && it.handlerType == null;
  if (filter === 'ia') return it.handlerType === 'BOT' || (it.channel === 'connectchat' && it.handlerType == null && it.status !== 'CLOSED');
  return true; // todas
}

export default function ConversasHub() {
  const { can } = usePermissions();
  const { user, me } = useAuth();
  const meId = me?.user?.id || user?.id || user?.sub || null;
  const canWhatsapp = WHATSAPP_VIEW_PERMS.some((p) => can(p));
  const canConnectchat = can('comm.connectchat.read');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('todas');
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState(null); // { channel, id }

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const [wa, cc] = await Promise.all([
      // tab:'all' — no backend o default é 'mine', que cortava a lista para só as do
      // próprio usuário. No hub a gente quer TUDO que o escopo deixa ver; o recorte
      // (Todas/Minhas/Aguardando/IA) é do próprio hub, no front, com meId.
      canWhatsapp ? listChats({ tab: 'all', take: 200 }).catch(() => []) : Promise.resolve([]),
      canConnectchat ? listConnectchatConversations().catch(() => []) : Promise.resolve([]),
    ]);
    const waRows = Array.isArray(wa) ? wa : (wa?.items ?? []);
    const ccRows = Array.isArray(cc) ? cc : (cc?.items ?? []);
    const waItems = waRows.map((c) => ({
      channel: 'whatsapp',
      id: c.id,
      // Ordem de preferência: (1) nome REAL do cliente (vem do IXC quando a
      // conversa foi vinculada), (2) pushName do WhatsApp (o que o próprio
      // contato configurou — "adelsonramos", "jhon"), (3) telefone formatado
      // se cabe BR/E.164 ou LID cru da WAHA, (4) "não identificado". O nome
      // real sempre ganha porque é o que o atendente/operador reconhece.
      name: c.linked_customer_name || c.contact_name || formatPhoneOrId(c.phone) || 'não identificado',
      initials: contactInitials(c.linked_customer_name || c.contact_name, c.phone),
      preview: c.last_message || '',
      time: timeOf(c.last_message_at),
      unread: c.unread_count || 0,
      status: c.attendance_status || 'OPEN',
      handlerType: c.current_handler_type ?? null,
      handlerId: c.current_handler_id ?? null,
      search: `${c.contact_name || ''} ${c.phone || ''} ${formatPhoneOrId(c.phone) || ''} ${c.linked_customer_name || ''}`.toLowerCase(),
    }));
    const ccItems = ccRows.map((c) => ({
      channel: 'connectchat',
      id: c.id,
      name: ccLabel(c),
      initials: (ccLabel(c).trim().slice(0, 2) || '?').toUpperCase(),
      preview: c.lastMessage || (c.status === 'OPEN' ? 'Conversa aberta' : 'Conversa encerrada'),
      time: timeOf(c.lastActivityAt ?? c.lastMessageAt ?? c.createdAt),
      unread: c.unread ? 1 : 0,
      status: c.attendance?.attendance_status ?? 'OPEN',
      handlerType: c.attendance?.current_handler_type ?? null,
      handlerId: c.attendance?.current_handler_id ?? null,
      search: `${ccLabel(c)} ${c.businessContact?.displayName || ''} ${c.businessContact?.phone || ''}`.toLowerCase(),
    }));
    setItems([...waItems, ...ccItems].sort((a, b) => b.time - a.time));
    if (!silent) setLoading(false);
  }, [canWhatsapp, canConnectchat]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = setInterval(() => load(true), POLL_MS);
    const refresh = () => void load(true);
    window.addEventListener('connectchat:viewed', refresh);
    return () => { clearInterval(timer); window.removeEventListener('connectchat:viewed', refresh); };
  }, [load]);

  const selectedWa = sel?.channel === 'whatsapp' ? sel.id : null;
  const selectedCc = sel?.channel === 'connectchat' ? sel.id : null;

  const q = query.trim().toLowerCase();
  const filteredItems = useMemo(
    () => items.filter((it) => matchFilter(it, filter, meId) && (!q || it.search.includes(q))),
    [items, filter, meId, q],
  );

  const counts = useMemo(() => {
    const out = {};
    for (const f of FILTERS) out[f.id] = items.filter((it) => matchFilter(it, f.id, meId)).length;
    return out;
  }, [items, meId]);

  return (
    <div className="flex flex-col overflow-hidden ap-glass-field" style={{ flex: 1, minHeight: 0 }}>
      {/* Faixa de filtros — largura TOTAL, no topo de tudo: por cima da lista e
          por cima do nome da conversa. Combinado com o Robson. Não fica presa à
          coluna da esquerda. */}
      <div
        className="shrink-0 ap-glass-soft su-noscrollbar"
        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderBottom: '1px solid hsl(var(--border) / 0.4)', overflowX: 'auto' }}
      >
        {FILTERS.map((f) => {
          const active = filter === f.id;
          const n = counts[f.id] || 0;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              aria-pressed={active}
              className="flex items-center gap-1.5 shrink-0"
              style={{
                border: 0, cursor: 'pointer', borderRadius: 999, lineHeight: 1,
                padding: '5px 12px', fontSize: 13, fontWeight: 600,
                background: active ? 'hsl(var(--primary))' : 'transparent',
                color: active ? '#fff' : 'hsl(var(--muted-foreground))',
              }}
            >
              <span>{f.label}</span>
              <span
                style={{
                  minWidth: 18, textAlign: 'center', borderRadius: 999, padding: '1px 6px',
                  fontSize: 11, fontWeight: 700,
                  background: active ? 'rgba(255,255,255,.22)' : 'hsl(var(--muted))',
                  color: active ? '#fff' : 'hsl(var(--muted-foreground))',
                }}
              >
                {n}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-1 min-h-0 overflow-hidden">
      {/* Lista unificada (os dois canais, com selo). No celular dá lugar ao detalhe. */}
      <aside
        className={`${sel ? 'hidden md:flex' : 'flex'} flex-col w-full md:w-80 lg:w-96 shrink-0 min-h-0 ap-glass-soft`}
        style={{ borderRight: '1px solid hsl(var(--border) / 0.4)' }}
      >
        <div style={{ padding: '8px 10px', borderBottom: '1px solid hsl(var(--border) / 0.4)' }}>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome ou telefone"
            aria-label="Buscar conversas por nome ou telefone"
            style={{
              width: '100%', boxSizing: 'border-box', height: 36,
              padding: '0 12px', borderRadius: 10, fontSize: 13,
              background: 'hsl(var(--popover))',
              border: '1px solid hsl(var(--border))',
              color: 'hsl(var(--foreground))', outline: 'none',
            }}
          />
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          {loading && items.length === 0 && (
            <div className="flex justify-center py-10"><Spinner /></div>
          )}
          {!loading && items.length === 0 && (
            <EmptyState
              icon="message"
              title="Nenhuma conversa"
              description="As conversas de WhatsApp e ConnectChat aparecem aqui."
            />
          )}
          {!loading && items.length > 0 && filteredItems.length === 0 && (
            <EmptyState icon="message" title="Nada neste filtro" description="Nenhuma conversa se encaixa no filtro selecionado." />
          )}
          {filteredItems.map((it) => {
            const active = sel?.channel === it.channel && sel?.id === it.id;
            return (
              <button
                key={`${it.channel}:${it.id}`}
                type="button"
                onClick={() => setSel({ channel: it.channel, id: it.id })}
                className="w-full text-left flex items-start gap-2.5"
                style={{
                  minHeight: 44, padding: '10px 12px', border: 0,
                  borderBottom: '1px solid hsl(var(--border) / 0.4)', font: 'inherit',
                  cursor: 'pointer', background: active ? 'hsl(var(--primary) / 0.2)' : 'transparent',
                }}
                aria-current={active ? 'true' : undefined}
              >
                <Avatar initials={it.initials} size="sm" alt="" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate" style={{ fontSize: 14, fontWeight: it.unread ? 700 : 500, color: 'hsl(var(--foreground))' }}>{it.name}</span>
                    <span className="shrink-0" style={{ fontSize: 10, color: 'hsl(var(--muted-foreground))' }}>{timeLabel(it.time)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2" style={{ marginTop: 2 }}>
                    <span className="truncate" style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>{it.preview || '—'}</span>
                    {it.unread > 0 && <span className="shrink-0 rounded-full bg-green-600 text-white px-2 text-xs" aria-label="Mensagem não lida">{it.channel === 'connectchat' ? 'Nova' : it.unread}</span>}
                    <Badge tone={it.channel === 'whatsapp' ? 'success' : 'info'}>
                      {it.channel === 'whatsapp' ? 'WhatsApp' : 'ConnectChat'}
                    </Badge>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Detalhe do canal selecionado — reaproveita a tela do canal, embutida. */}
      <div className={`${sel ? 'flex' : 'hidden md:flex'} flex-1 min-w-0 min-h-0`}>
        {!sel && (
          <div className="flex-1 flex items-center justify-center">
            <EmptyState
              icon="message"
              title="Escolha uma conversa"
              description="Selecione uma conversa da lista para começar a atender."
            />
          </div>
        )}
        {sel?.channel === 'whatsapp' && canWhatsapp && (
          <WhatsappConversas embedded selectedChatId={selectedWa} />
        )}
        {sel?.channel === 'connectchat' && canConnectchat && (
          <ConnectchatConversas embedded selectedConversationId={selectedCc} />
        )}
      </div>
      </div>
    </div>
  );
}
