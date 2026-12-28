import { RichMessage } from './whatsapp.types';

export function safeHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

/** Converte um único link rotulado em ação; múltiplos links seguem clicáveis em texto. */
export function messageWithActions(message: RichMessage): RichMessage {
  if (message.kind !== 'text') return message;
  const normalized = message.body.replace(/(?:^|\n)(?:Boleto|Baixar boleto):\s*(https:\/\/[^\s<>]+)/gi,
    (_, url: string) => `\n[Baixar boleto](${url})`);
  const matches = [...normalized.matchAll(/\[([^\]\n]{1,80})\]\((https:\/\/[^\s)]+)\)/g)];
  if (matches.length !== 1 || !safeHttpsUrl(matches[0][2])) return message;
  const match = matches[0];
  const body = normalized.replace(match[0], '').trim() || match[1];
  if (match[1].length > 20 || body.length > 1024) return message;
  return { kind: 'cta_url', body, cta: { text: match[1], url: match[2] } };
}

/** A Meta aceita uma URL por botão CTA. Separa títulos com seus próprios links. */
export function splitMessageActions(message: RichMessage): RichMessage[] {
  if (message.kind !== 'text') return [message];
  const normalized = message.body.replace(/(?:^|\n)(?:Boleto|Baixar boleto):\s*(https:\/\/[^\s<>]+)/gi,
    (_, url: string) => `\n[Baixar boleto](${url})`);
  const matches = [...normalized.matchAll(/\[([^\]\n]{1,20})\]\((https:\/\/[^\s)]+)\)/g)]
    .filter((match) => safeHttpsUrl(match[2]));
  if (matches.length < 2) return [messageWithActions({ kind: 'text', body: normalized })];
  const result: RichMessage[] = [];
  let offset = 0;
  for (const match of matches) {
    const body = normalized.slice(offset, match.index).trim() || match[1];
    if (body.length > 1024) {
      result.push({ kind: 'text', body });
      result.push({ kind: 'cta_url', body: match[1], cta: { text: match[1], url: match[2] } });
    } else {
      result.push({ kind: 'cta_url', body, cta: { text: match[1], url: match[2] } });
    }
    offset = match.index! + match[0].length;
  }
  const tail = normalized.slice(offset).trim();
  if (tail) result.push({ kind: 'text', body: tail });
  return result;
}

/** WhatsApp recebe URLs literais, sem sintaxe Markdown que ele não interpreta. */
export function whatsappPlainLinks(body: string): string {
  return body.replace(/\[([^\]\n]{1,80})\]\((https:\/\/[^\s)]+)\)/g,
    (original, label: string, url: string) => safeHttpsUrl(url) ? `${label}: ${url}` : original);
}
