import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Banner, Button, Card, ConfirmDialog, EmptyState, Spinner, useToast } from '@/components/ds';
import { formatDateTime } from '../../lib/format';
import {
  createBackup, deleteBackup, downloadBackup, getCurrentBackupOperation,
  listBackups, restoreBackup, uploadBackup,
} from '../../services/system';
import { OperationLog } from './_components';
import { bytes, isTemporaryRestartError } from './_helpers';

// Aba Backups — listar, gerar, enviar, baixar, restaurar e excluir. A
// restauração para a API de propósito e reconecta sozinha (polling tolera 502).
export default function Backups() {
  const toast = useToast();
  const toastRef = useRef(toast);
  const inputRef = useRef(null);
  const lastOperationStatus = useRef(null);
  const operationId = useRef(null);
  const restoreSubmitted = useRef(false);
  const [items, setItems] = useState([]);
  const [operation, setOperation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [reconnecting, setReconnecting] = useState(false);
  toastRef.current = toast;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [files, current] = await Promise.all([listBackups(), getCurrentBackupOperation(operationId.current)]);
      setItems(files);
      setOperation(current);
      if (current?.id && current.status === 'RUNNING') operationId.current = current.id;
      setReconnecting(false);
      const previous = lastOperationStatus.current;
      if (previous === 'RUNNING' && current?.status === 'SUCCESS') {
        toastRef.current.success(current.kind === 'RESTORE' ? 'Restauração concluída. A aplicação voltou a responder.' : 'Backup concluído.');
      }
      if (previous === 'RUNNING' && current?.status === 'FAILED') {
        toastRef.current.error(`A ${current.kind === 'RESTORE' ? 'restauração' : 'geração de backup'} falhou.`);
      }
      lastOperationStatus.current = current?.status ?? null;
      if (current?.status !== 'RUNNING') {
        restoreSubmitted.current = false;
        operationId.current = null;
      }
    } catch (err) {
      // Durante restore a API é deliberadamente parada. Nginx responde 502 por
      // alguns segundos; não transforme polling em uma chuva de alertas.
      if (restoreSubmitted.current && isTemporaryRestartError(err)) {
        setReconnecting(true);
      } else if (!silent) {
        toastRef.current.error(err.message);
      }
    }
    finally { if (!silent) setLoading(false); }
  // useToast muda quando uma notificação é adicionada. Mantê-lo nas
  // dependências reexecutaria o carregamento inicial a cada toast e, durante
  // um 502 de restart, criaria uma cascata infinita de mensagens.
  }, []);

  useEffect(() => { load(); }, [load]);
  const active = operation?.status === 'RUNNING';
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => load(true), 2_000);
    return () => clearInterval(timer);
  }, [active, load]);

  async function generate() {
    setBusy(true);
    try {
      const created = await createBackup();
      operationId.current = created?.id || null;
      lastOperationStatus.current = 'RUNNING';
      setOperation({ id: operationId.current, kind: 'BACKUP', status: 'RUNNING', log_lines: [] });
      toast.success('Backup iniciado.');
      await load(true);
    }
    catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try { await uploadBackup(file); toast.success('Backup enviado.'); await load(true); }
    catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  async function download(file) {
    setBusy(true);
    try {
      const blob = await downloadBackup(file);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = file; link.click(); URL.revokeObjectURL(url);
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  async function actConfirmed() {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.type === 'delete') { await deleteBackup(confirm.file); toast.success('Backup excluído.'); }
      else {
        const created = await restoreBackup(confirm.file);
        operationId.current = created?.id || null;
        restoreSubmitted.current = true;
        lastOperationStatus.current = 'RUNNING';
        setOperation({ id: operationId.current, kind: 'RESTORE', status: 'RUNNING', file_name: confirm.file, log_lines: [] });
        toast.success('Restauração iniciada. A aplicação será reconectada automaticamente ao final.');
      }
      setConfirm(null);
      // O restore para PM2 logo após o 202. A primeira consulta só deve ocorrer
      // depois de a unidade transiente ter iniciado, nunca no mesmo tick.
      if (confirm.type === 'restore') window.setTimeout(() => { void load(true); }, 1_000);
      else await load(true);
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <Banner tone="warning" title="Restauração substitui a instância">
        Antes de restaurar, gere e baixe um backup atual. A restauração substitui banco e arquivos e reinicia os serviços.
      </Banner>
      {operation && <OperationLog operation={operation} reconnecting={reconnecting} />}
      <Card><div className="p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" loading={busy} disabled={active} onClick={generate}>Gerar backup</Button>
          <Button variant="secondary" disabled={busy || active} onClick={() => inputRef.current?.click()}>Enviar backup</Button>
          <input ref={inputRef} className="hidden" type="file" onChange={upload} />
        </div>
        {loading ? <Spinner size="md" /> : !items.length ? (
          <EmptyState icon="database" title="Nenhum backup" description="Gere um backup antes de qualquer manutenção de risco." />
        ) : (
          <div className="space-y-2">
            {items.map((backup) => {
              const file = backup.file || backup.file_name || backup.name;
              return (
                <div key={file} className="flex flex-wrap items-center justify-between gap-3 rounded p-3" style={{ border: '1px solid hsl(var(--border))' }}>
                  <div className="min-w-0">
                    <code className="block truncate" style={{ fontFamily: 'monospace' }}>{file}</code>
                    <span className="text-xs" style={{ color: 'hsl(var(--muted-foreground))' }}>
                      {bytes(backup.size_bytes ?? backup.size)} · {formatDateTime(backup.created_at)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" disabled={busy || active} onClick={() => download(file)}>Baixar</Button>
                    <Button variant="secondary" size="sm" disabled={busy || active} onClick={() => setConfirm({ type: 'restore', file })}>Restaurar</Button>
                    <Button variant="danger" size="sm" disabled={busy || active} onClick={() => setConfirm({ type: 'delete', file })}>Excluir</Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div></Card>
      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => !busy && setConfirm(null)}
        onConfirm={actConfirmed}
        loading={busy}
        danger
        title={confirm?.type === 'restore' ? 'Restaurar backup' : 'Excluir backup'}
        message={confirm?.type === 'restore'
          ? `Restaurar ${confirm?.file || ''}? Banco e arquivos atuais serão substituídos.`
          : `Excluir ${confirm?.file || ''}? Esta ação não pode ser desfeita.`}
        confirmLabel={confirm?.type === 'restore' ? 'Restaurar' : 'Excluir'}
      />
    </div>
  );
}
