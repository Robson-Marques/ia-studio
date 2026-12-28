import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { ConnectchatMessage } from '../../../shared/integration/connectchat.client';

/** Gera páginas a partir do histórico integral, preservando ordem e anexos identificados. */
export async function renderConnectchatTranscript(name: string, messages: ConnectchatMessage[]): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]);
  let y = 794;
  const printable = (value: string) => Array.from(value).map((char) => {
    if (char === '\n' || char === '\r') return char;
    try { font.encodeText(char); return char; } catch { return `[U+${char.codePointAt(0)!.toString(16).toUpperCase()}]`; }
  }).join('');
  const line = (text: string, heading = false) => {
    const face = heading ? bold : font;
    const size = heading ? 11 : 10;
    for (const paragraph of printable(text).replace(/\r/g, '').split('\n')) {
      let current = '';
      const draw = () => {
        if (y < 48) { page = pdf.addPage([595, 842]); y = 794; }
        if (current) page.drawText(current, { x: 42, y, size, font: face, color: rgb(0.12, 0.16, 0.2) });
        y -= 15;
        current = '';
      };
      for (const char of paragraph) {
        if (current && face.widthOfTextAtSize(current + char, size) > 510) draw();
        current += char;
      }
      draw();
    }
  };
  line(`Conversa ConnectChat — ${name}`, true);
  line(`Exportado em ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`);
  for (const message of messages) {
    y -= 7;
    const date = new Date(message.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    line(`${message.senderKind === 'CUSTOMER' ? 'Cliente' : 'Empresa'} — ${date}`, true);
    if (message.body) line(message.body);
    for (const action of message.actions ?? []) line(`${action.label}: ${action.url}`);
    for (const attachment of message.attachments ?? []) line(`[Anexo: ${attachment.originalName} · ${attachment.mimeType}]`);
  }
  return Buffer.from(await pdf.save());
}
