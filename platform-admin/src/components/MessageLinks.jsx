import React from 'react';

/** Renderiza links seguros de mensagens recebidas ou enviadas como ações clicáveis. */
export default function MessageLinks({ body }) {
  const parts = [];
  const pattern = /\[([^\]\n]{1,80})\]\((https:\/\/[^\s)]+)\)|https:\/\/[^\s<>]+/g;
  let offset = 0;
  for (const match of body.matchAll(pattern)) {
    const raw = match[2] || match[0];
    const url = raw.replace(/[.,;!?]+$/, '');
    let parsed;
    try { parsed = new URL(url); } catch { continue; }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) continue;
    parts.push(<React.Fragment key={`t${match.index}`}>{body.slice(offset, match.index)}</React.Fragment>);
    const label = match[1] || (parsed.hostname === 'wa.me' ? 'Chamar no WhatsApp' : 'Abrir link');
    parts.push(<a key={`a${match.index}`} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex rounded-lg border px-2 py-1 my-1 font-semibold" style={{ color: 'inherit', borderColor: 'currentColor' }}>{label} ↗</a>);
    offset = match.index + (match[2] ? match[0].length : url.length);
  }
  if (!parts.length) return <p className="whitespace-pre-wrap break-words">{body}</p>;
  return <div className="whitespace-pre-wrap break-words">{parts}{body.slice(offset)}</div>;
}
