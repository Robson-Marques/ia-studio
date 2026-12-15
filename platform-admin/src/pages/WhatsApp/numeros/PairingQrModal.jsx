import React from 'react';
import { Badge, Button, Modal } from '@/components/ds';
import LidDiagnosticsPanel from './LidDiagnosticsPanel';

export default function PairingQrModal({ pairing, pairingState, busy, onClose, onRenew, onSessionRecreated }) {
  return (
    <Modal
      open={Boolean(pairing)}
      onClose={onClose}
      title={pairing ? `QR Code — ${pairing.name}` : 'QR Code'}
      maxWidth={pairingState?.connected ? 720 : 520}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Fechar</Button>
          {!pairingState?.connected && <Button variant="primary" icon="refresh" loading={busy} onClick={onRenew}>Gerar novo QR</Button>}
        </div>
      }
    >
      <div className="space-y-4" style={{ textAlign: 'center' }}>
        {pairingState?.connected ? (
          <><Badge tone="success">Conectado</Badge><p style={{ color: 'hsl(var(--muted-foreground))' }}>O número já está ativo e pode receber mensagens na Central de Atendimento.</p></>
        ) : pairingState?.qr ? (
          <>
            <p style={{ margin: 0 }}>No WhatsApp do celular, abra <strong>Aparelhos conectados</strong> e leia este código.</p>
            <div className="flex flex-col items-center gap-3">
              <div style={{ background: '#fff', padding: 12, display: 'inline-block', borderRadius: '10px' }}>
                <img src={pairingState.qr} alt="QR Code para conectar o WhatsApp" style={{ width: 280, height: 280, display: 'block' }} />
              </div>
              <Badge tone="warning">Aguardando leitura</Badge>
            </div>
          </>
        ) : (
          <><p style={{ color: 'hsl(var(--muted-foreground))' }}>Preparando a sessão e o QR Code…</p><Badge tone="warning">{pairingState?.status || 'iniciando'}</Badge></>
        )}
      </div>
      {pairing?.id && pairingState?.connected && (
        <div className="mt-4" style={{ textAlign: 'left' }}>
          <LidDiagnosticsPanel connectionId={pairing.id} onSessionRecreated={onSessionRecreated} />
        </div>
      )}
    </Modal>
  );
}
