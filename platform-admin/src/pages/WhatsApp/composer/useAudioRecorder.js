import { useEffect, useRef, useState } from 'react';

export function pickAudioMime({ allowWebm = false } = {}) {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    ...(allowWebm ? ['audio/webm;codecs=opus'] : []),
    'audio/ogg;codecs=opus',
    'audio/mp4',
    ...(allowWebm ? ['audio/webm'] : []),
  ];
  return candidates.find((mime) => {
    try { return MediaRecorder.isTypeSupported(mime); } catch { return false; }
  }) ?? null;
}

export const fmtTime = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const MAX_MS = 5 * 60 * 1000;

/** Gravação com prévia. WebM pode ser habilitado para canais que o aceitam. */
export function useAudioRecorder({ onError, allowWebm = false } = {}) {
  const [state, setState] = useState('idle');
  const [secs, setSecs] = useState(0);
  const [blob, setBlob] = useState(null);
  const [url, setUrl] = useState(null);
  const recorder = useRef(null);
  const stream = useRef(null);
  const timer = useRef(null);
  const objectUrl = useRef(null);
  const generation = useRef(0);
  const starting = useRef(false);
  const elapsed = useRef(0);
  const startedAt = useRef(0);
  const errorHandler = useRef(onError);
  errorHandler.current = onError;

  function release() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    const mr = recorder.current;
    if (mr) {
      mr.onstop = null;
      mr.ondataavailable = null;
      mr.onerror = null;
      if (mr.state !== 'inactive') { try { mr.stop(); } catch { /* já encerrado */ } }
    }
    recorder.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }

  useEffect(() => () => {
    generation.current += 1;
    release();
  }, []);

  function tick() {
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => {
      const duration = elapsed.current + Date.now() - startedAt.current;
      setSecs(Math.floor(duration / 1000));
      if (duration >= MAX_MS) stop();
    }, 250);
  }

  async function start() {
    if (starting.current || recorder.current) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      errorHandler.current?.('O microfone exige uma conexão HTTPS ou localhost e permissão do navegador.');
      return;
    }
    const mime = pickAudioMime({ allowWebm });
    if (!mime) {
      errorHandler.current?.('Este navegador não oferece um formato de gravação compatível.');
      return;
    }
    const session = ++generation.current;
    starting.current = true;
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session !== generation.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const chunks = [];
      const mr = new MediaRecorder(media, { mimeType: mime });
      recorder.current = mr;
      mr.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
      mr.onstop = () => {
        if (session !== generation.current) return;
        const result = new Blob(chunks, { type: mr.mimeType || mime });
        release();
        if (!result.size) {
          setState('idle');
          errorHandler.current?.('A gravação ficou vazia. Tente novamente.');
          return;
        }
        objectUrl.current = URL.createObjectURL(result);
        setBlob(result);
        setUrl(objectUrl.current);
        setState('preview');
      };
      mr.onerror = () => {
        generation.current += 1;
        release();
        setState('idle');
        errorHandler.current?.('Não foi possível concluir a gravação.');
      };
      mr.start(100);
      elapsed.current = 0;
      startedAt.current = Date.now();
      setSecs(0);
      setState('recording');
      tick();
    } catch (error) {
      if (session !== generation.current) return;
      release();
      setState('idle');
      errorHandler.current?.(error?.name === 'NotAllowedError'
        ? 'O navegador bloqueou o microfone. Libere o acesso e tente novamente.'
        : (error?.message || 'Não foi possível usar o microfone.'));
    } finally {
      if (session === generation.current) starting.current = false;
    }
  }

  function pause() {
    if (recorder.current?.state !== 'recording') return;
    recorder.current.pause();
    elapsed.current += Date.now() - startedAt.current;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setSecs(Math.floor(elapsed.current / 1000));
    setState('paused');
  }

  function resume() {
    if (recorder.current?.state !== 'paused') return;
    recorder.current.resume();
    startedAt.current = Date.now();
    setState('recording');
    tick();
  }

  function stop() {
    const mr = recorder.current;
    if (!mr || mr.state === 'inactive') return;
    if (mr.state === 'recording') elapsed.current += Date.now() - startedAt.current;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setSecs(Math.floor(elapsed.current / 1000));
    mr.stop();
  }

  function cancel() {
    generation.current += 1;
    starting.current = false;
    release();
    setBlob(null);
    setUrl(null);
    setState('idle');
    setSecs(0);
  }

  function redo() { cancel(); void start(); }

  function toFile() {
    if (!blob) return null;
    const mime = blob.type.split(';')[0];
    const ext = mime === 'audio/webm' ? 'webm' : mime === 'audio/ogg' ? 'ogg' : 'm4a';
    return new File([blob], `audio-${Date.now()}.${ext}`, { type: mime });
  }

  return { state, secs, url, blob, isBusy: state !== 'idle', start, pause, resume, stop, cancel, redo, toFile };
}
