import React from 'react';
import MessageLinks from '../../components/MessageLinks';

// O mesmo endereço enviado no texto é exibido como ação nos dois lados.
export default function CommercialMessage({ body, actions }) {
  if (Array.isArray(actions) && actions.length) return <>
    <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 14 }}>{body}</p>
    {actions.map((action, index) => {
      try {
        const url = new URL(action.url);
        if (url.protocol !== 'https:' || url.username || url.password) return null;
        return <a key={index} href={url.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 mt-2 text-sm font-semibold" style={{ borderColor: 'currentColor', color: 'inherit' }}>{action.label} ↗</a>;
      } catch { return null; }
    })}
  </>;
  const match = /(?:^|\n)Chamar o comercial: (https:\/\/wa\.me\/\d{10,15})(?=\s|$)/.exec(body);
  if (!match) return <MessageLinks body={body} />;
  const text = body.replace(match[0], '').trim();
  return <>
    {text && <p style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 14 }}>{text}</p>}
    <a href={match[1]} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 mt-2 text-sm font-semibold" style={{ borderColor: 'currentColor', color: 'inherit' }}>Chamar o comercial no WhatsApp ↗</a>
  </>;
}
