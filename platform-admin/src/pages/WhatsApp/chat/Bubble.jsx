import React from 'react';
import ChatMedia from './ChatMedia';
import StatusTicks from './StatusTicks';
import MessageLinks from '../../../components/MessageLinks';

// Balão de mensagem — verde à direita (OUTGOING), branco à esquerda. As cores
// são fixas de propósito (convenção do WhatsApp — ver comentário no ChatWindow.jsx).
export default function Bubble({ chatId, message, reactions }) {
  const outgoing = message.direction === 'OUTGOING';
  return (
    <div className={outgoing ? 'flex justify-end' : 'flex justify-start'}>
      <div
        className={`relative max-w-[80%] md:max-w-[65%] text-sm space-y-1 ${outgoing ? 'ap-glass-accent' : 'ap-glass'}`}
        style={{
          padding: '10px',
          borderRadius: 16,
          color: outgoing ? '#fff' : 'hsl(var(--foreground))',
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
          <MessageLinks body={message.content} />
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
        <div className="flex items-center gap-1 justify-end" style={{ fontSize: 10, color: outgoing ? 'rgba(255,255,255,.75)' : 'hsl(var(--muted-foreground))' }}>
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
