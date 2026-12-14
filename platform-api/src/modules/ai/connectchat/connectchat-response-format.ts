export function isRepeatAnswer(a: string, b: string): boolean {
  if (!a || !b) return false;
  const tokens = (text: string) =>
    new Set(
      text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((part) => part.length > 2),
    );
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size < 4 || tb.size < 4) return false;
  const common = [...ta].filter((w) => tb.has(w)).length;
  return common / Math.max(ta.size, tb.size, 1) >= 0.8;
}
// Leitura em chat: uma frase por linha. Determinístico e conservador — só
// quebra após . ! ? seguido de espaço e início de nova frase (maiúscula/acento
// /aspas). NÃO quebra decimais, IP, hora (18:35), CPF nem valores (R$ 89,90).
// Garante o resultado independentemente de o modelo ter formatado ou não.
export function breakSentences(text: string): string {
  if (!text) return text;
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((para) => para.replace(/([.!?])\s+(?=[A-ZÀ-ÖØ-Þ"'])/g, '$1\n').replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
