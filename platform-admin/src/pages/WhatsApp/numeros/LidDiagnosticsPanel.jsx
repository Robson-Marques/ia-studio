import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Banner, Button, Card, ConfirmDialog, useToast } from '@/components/ds';
import { usePermissions } from '../../../hooks/usePermissions';
import { getLidDiagnostics, recreateWahaWithStore, resolveLids } from '../../../services/whatsapp';

// Painel de "Captura de números" por connection WAHA, exibido inline no card
// da connection na página WhatsApp > Números.
//
// Nasceu da v0.13.30 pra resolver uma falha recorrente de experiência: o
// mecanismo de resolver LID → telefone real depende do Store do NOWEB estar
// habilitado na sessão WAHA; quando está desligado, a resolução falha
// silenciosamente (só loga no servidor). Agora o operador vê o estado da
// captura direto no painel e consegue acionar a varredura num clique.
//
export default function LidDiagnosticsPanel({ connectionId, onSessionRecreated }) {
  const toast = useToast();
  const { can } = usePermissions();
  const canResolve = can('integrations.connections.write');
  const [diag, setDiag] = useState(null);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(false);
  const [recreating, setRecreating] = useState(false);
  const [confirmRecreate, setConfirmRecreate] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getLidDiagnostics(connectionId);
      setDiag(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [connectionId, toast]);

  useEffect(() => { load(); }, [load]);

  async function resolveNow() {
    setResolving(true);
    try {
      const result = await resolveLids(connectionId);
      setDiag(result);
      if (!result.sessionFound) {
        toast.warn('Sessão WAHA não encontrada. Verifique se o número está conectado.');
      } else if (result.storeEnabled === false) {
        toast.warn('Store do NOWEB está desligado — recriação da sessão necessária.');
      } else if (result.updated === 0 && result.mappingsCount === 0) {
        toast.info('A WAHA ainda não tem mapeamentos. Se a sessão foi recriada agora, aguarde o fullSync terminar e tente de novo.');
      } else if (result.updated === 0) {
        toast.info(`${result.mappingsCount} mapeamentos conhecidos pela WAHA, mas nenhum chat local precisou de atualização.`);
      } else {
        toast.success(`${result.updated} chat(s) atualizado(s) com o telefone real.`);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setResolving(false);
    }
  }

  async function recreateWithStore() {
    setRecreating(true);
    try {
      const state = await recreateWahaWithStore(connectionId);
      setConfirmRecreate(false);
      onSessionRecreated?.(state);
      if (state.connected) await load();
      toast.success('Sessão recriada com captura de números. Escaneie o novo QR Code para reconectar.');
    } catch (err) {
      onSessionRecreated?.({ status: 'PENDING_AUTH', connected: false, qr: null });
      toast.error(err.message);
    } finally {
      setRecreating(false);
    }
  }

  if (loading) return null;
  if (!diag) return null;

  const storeTone = diag.sessionFound
    ? (diag.storeEnabled ? 'success' : 'danger')
    : 'neutral';
  const storeLabel = !diag.sessionFound ? 'Sessão não encontrada'
    : diag.storeEnabled ? 'Store NOWEB ligado'
    : 'Store NOWEB DESLIGADO';

  return (
    <Card className="ap-glass-soft">
      <div className="p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold m-0">Captura de números de telefone</p>
            <p className="text-xs m-0" style={{ color: 'hsl(var(--muted-foreground))' }}>
              Quando a WAHA recebe mensagens, às vezes entrega um identificador interno (LID) no lugar do telefone. Esta varredura troca o LID pelo número real.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone={storeTone}>{storeLabel}</Badge>
            {canResolve && diag.sessionFound && diag.storeEnabled === false && (
              <Button
                variant="danger"
                loading={recreating}
                onClick={() => setConfirmRecreate(true)}
                title="Apaga somente esta sessão WAHA e exige uma nova leitura do QR Code"
              >
                Habilitar captura
              </Button>
            )}
            {canResolve && diag.sessionFound && diag.storeEnabled !== false && (
              <Button variant="primary" loading={resolving} onClick={resolveNow}>Resolver agora</Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 pt-1">
          <Metric label="Chats dessa connection" value={diag.totalChats} />
          <Metric
            label="Ainda com LID (não resolvidos)"
            value={diag.pendingLidChats}
            tone={diag.pendingLidChats > 0 ? 'warning' : 'neutral'}
          />
          {'mappingsCount' in diag && (
            <Metric label="Mapeamentos WAHA" value={diag.mappingsCount} />
          )}
        </div>

        {diag.storeEnabled === false && (
          <Banner tone="danger" title="Captura de números não está funcionando">
            O Store do NOWEB está desligado nesta sessão WAHA. Sem ele, os endpoints oficiais de LID não respondem e os números nunca são resolvidos.
            Use <strong>Habilitar captura</strong> para recriar esta sessão com o Store ligado. O WhatsApp será desconectado e será necessário escanear um novo QR Code.
          </Banner>
        )}

        {!diag.sessionFound && (
          <Banner tone="warning">
            A sessão WAHA não foi encontrada. Isso costuma significar que o número está desconectado ou que a URL/chave da WAHA está divergente.
          </Banner>
        )}
      </div>
      <ConfirmDialog
        open={confirmRecreate}
        onClose={() => setConfirmRecreate(false)}
        onConfirm={recreateWithStore}
        loading={recreating}
        danger
        title="Recriar sessão do WhatsApp?"
        confirmLabel="Recriar e mostrar QR"
        message="Esta ação encerra a sessão atual, apaga os dados guardados pela WAHA para este número e exige escanear um novo QR Code. A sincronização completa pode trazer mensagens antigas de volta ao IA Studio; se quiser limpar o histórico local, execute o SQL de limpeza depois de reconectar."
      />
    </Card>
  );
}

function Metric({ label, value, tone = 'neutral' }) {
  const color = tone === 'warning' ? 'hsl(var(--warning))' : 'hsl(var(--foreground))';
  return (
    <div
      className="rounded p-3"
      style={{ border: '1px solid hsl(var(--border))' }}
    >
      <p className="text-xs m-0" style={{ color: 'hsl(var(--muted-foreground))' }}>{label}</p>
      <p className="text-lg font-bold mt-1 mb-0" style={{ color }}>{value}</p>
    </div>
  );
}
