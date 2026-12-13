// Helpers puros compartilhados entre Atualizacao e Backups — sem JSX, sem
// dependência de React. Um arquivo responde uma pergunta: aqui só formatação
// e classificação de estados.

export function statusTone(status) {
  return status === 'SUCCESS' ? 'success'
    : status === 'FAILED' ? 'danger'
    : status === 'RUNNING' ? 'warning'
    : 'neutral';
}

// Erros transientes de HTTP durante restore: a API cai de propósito por alguns
// segundos. Nginx responde 502/503/504 nesse intervalo — não transformar em
// chuva de alertas.
export function isTemporaryRestartError(error) {
  return /\b(502|503|504)\b|bad gateway|service unavailable|gateway timeout/i.test(String(error?.message || ''));
}

// Registro herdado do snapshot de backup: marcado pela API no momento do
// restore, significa "operação encerrada à força pra não bloquear a nova".
export function isSnapshotOperation(operation) {
  return String(operation?.error || '').startsWith('Operação herdada do snapshot de backup');
}

// Formatação de tamanho de arquivo (B / KB / MB / GB / TB).
export function bytes(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(n) / Math.log(1024));
  return `${(n / (1024 ** i)).toFixed(i ? 1 : 0)} ${units[i]}`;
}
