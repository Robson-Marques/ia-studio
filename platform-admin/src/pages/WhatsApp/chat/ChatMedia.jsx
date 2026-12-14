import React, { useEffect, useRef, useState } from 'react';
import { DSIcon, Spinner, useToast } from '@/components/ds';
import { downloadChatMedia } from '../../../services/whatsapp';
import AudioPlayer from '../../Conversas/components/AudioPlayer';
import PdfThumbnail from '../PdfThumbnail';
import VideoPlayer from '../VideoPlayer';

// Mídia da Central: baixa sob demanda pelo proxy autenticado do backend.
// WAHA nem sempre envia filename/mimetype no eco ou no recebimento — por isso
// o código detecta PDF/vídeo pelo cabeçalho do próprio arquivo quando faltam
// metadados.
export default function ChatMedia({ chatId, message }) {
  const toast = useToast();
  const media = message.media || {};
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [pageCount, setPageCount] = useState(null);
  const targetRef = useRef(null);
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
          <div className="text-[10px] text-[hsl(var(--muted-foreground))]">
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
