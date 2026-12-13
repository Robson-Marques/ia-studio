import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Banner, Button, Card, ConfirmDialog, EmptyState, Spinner, useToast } from '@/components/ds';
import {
  getCurrentUpgrade, getUpgradeHistory, getVersion,
  releaseUpgradeLock, startUpgrade,
} from '../../services/system';
import { History, Metric, UpgradeLog } from './_components';

// Aba Atualização — mostra versão instalada, versões disponíveis, histórico e
// log da atualização em andamento. Liberar o lock registra falha e permite
// nova tentativa (não reverte arquivos já aplicados).
export default function Atualizacao() {
  const toast = useToast();
  const [version, setVersion] = useState({ current_version: '—', available: [], backups_retained: 0, remote_synced: true });
  const [current, setCurrent] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [confirmVersion, setConfirmVersion] = useState(null);
  const [starting, setStarting] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const previousStatus = useRef(null);

  const load = useCallback(async (silent = false, force = false) => {
    if (!silent) setLoading(true);
    try {
      const [info, running, entries] = await Promise.all([
        getVersion(force).catch(() => null),
        getCurrentUpgrade().catch(() => null),
        getUpgradeHistory().catch(() => []),
      ]);
      if (info) setVersion(info);
      setHistory(entries);
      if (running) {
        const prior = previousStatus.current;
        if (prior === 'RUNNING' && running.status === 'SUCCESS') toast.success('Atualização concluída. A versão instalada foi recarregada.');
        if (prior === 'RUNNING' && running.status === 'FAILED') toast.error(`Atualização falhou${running.error_step ? ` na etapa ${running.error_step}` : ''}.`);
        previousStatus.current = running.status;
        setCurrent(running);
      }
    } catch (err) {
      if (!silent) toast.error(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);
  const running = current?.status === 'RUNNING';
  useEffect(() => {
    const timer = setInterval(() => load(true), running ? 2_000 : 30_000);
    return () => clearInterval(timer);
  }, [load, running]);

  async function refresh() {
    setChecking(true);
    try {
      await load(true, true);
      toast.success('Versões verificadas.');
    } finally { setChecking(false); }
  }

  async function confirmUpgrade() {
    if (!confirmVersion) return;
    setStarting(true);
    try {
      await startUpgrade(confirmVersion);
      previousStatus.current = 'RUNNING';
      setCurrent({ status: 'RUNNING', to_version: confirmVersion, log_lines: [], started_at: new Date().toISOString() });
      setConfirmVersion(null);
      toast.success('Atualização iniciada. O log será exibido abaixo.');
      await load(true);
    } catch (err) { toast.error(err.message); }
    finally { setStarting(false); }
  }

  async function releaseLock() {
    setReleasing(true);
    try {
      await releaseUpgradeLock();
      previousStatus.current = null;
      await load(true);
      toast.success('Lock órfão liberado e registrado como falha.');
    } catch (err) { toast.error(err.message); }
    finally { setReleasing(false); }
  }

  const orphan = Boolean(current?.orphan_lock) || (running && current?.started_at && Date.now() - new Date(current.started_at).getTime() > 10 * 60 * 1000);
  const available = version.available || [];

  return (
    <div className="space-y-4">
      {orphan && (
        <Banner tone="warning" title="Atualização travada">
          O processo está marcado como em execução há mais de 10 minutos. Liberar o lock registra falha e permite nova tentativa; não reverte arquivos já aplicados.
          <div className="mt-3"><Button variant="secondary" loading={releasing} onClick={releaseLock}>Liberar lock</Button></div>
        </Banner>
      )}
      {!version.remote_synced && <Banner tone="warning">Não foi possível consultar o repositório remoto. A lista de versões pode estar desatualizada.</Banner>}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Metric label="Versão instalada" value={version.current_version} />
        <Metric label="Versões disponíveis" value={available.length ? available[0] : 'Nenhuma'} detail={available.length ? `${available.length} versão(ões) pronta(s)` : 'Instância atualizada'} />
        <Metric label="Backups retidos" value={String(version.backups_retained ?? 0)} />
      </div>
      <Card><div className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold m-0">Atualizar software</p>
            <p className="text-sm m-0" style={{ color: 'hsl(var(--muted-foreground))' }}>O processo é exclusivo desta instância e grava o histórico para auditoria.</p>
          </div>
          <Button variant="secondary" loading={checking} onClick={refresh}>Verificar versões</Button>
        </div>
        {loading ? <Spinner size="md" /> : available.length === 0 ? (
          <EmptyState icon="check-circle" title="Tudo atualizado" description="Nenhuma versão mais recente está disponível." />
        ) : (
          <div className="space-y-2">
            {available.map((item) => (
              <div key={item} className="flex flex-wrap items-center justify-between gap-3 rounded p-3" style={{ border: '1px solid hsl(var(--border))' }}>
                <code style={{ fontFamily: 'monospace' }}>{item}</code>
                <Button variant="primary" disabled={running} onClick={() => setConfirmVersion(item)}>Atualizar para esta versão</Button>
              </div>
            ))}
          </div>
        )}
      </div></Card>
      {current && <UpgradeLog current={current} />}
      <Card><div className="p-5 space-y-3">
        <p className="font-semibold m-0">Histórico de atualização</p>
        {!history.length
          ? <p className="text-sm m-0" style={{ color: 'hsl(var(--muted-foreground))' }}>Ainda não houve atualização registrada nesta instância.</p>
          : <History entries={history} />}
      </div></Card>
      <ConfirmDialog
        open={Boolean(confirmVersion)}
        onClose={() => !starting && setConfirmVersion(null)}
        onConfirm={confirmUpgrade}
        loading={starting}
        title="Iniciar atualização"
        message={`Atualizar esta instância para ${confirmVersion || ''}? Um backup recente é recomendado antes de continuar.`}
        confirmLabel="Iniciar atualização"
      />
    </div>
  );
}
