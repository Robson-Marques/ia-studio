import React, { useState } from 'react';
import { SegmentedControl } from '@ui';
import { usePermissions } from '../../hooks/usePermissions';
import WhatsappConversas from '../WhatsApp/Conversas';
import ConnectchatConversas from '../ConnectChat/Conversas';

const WHATSAPP_VIEW_PERMS = [
  'comm.whatsapp.view.assigned',
  'comm.whatsapp.view.unassigned',
  'comm.whatsapp.view.team',
  'comm.whatsapp.view.all',
];

// Conversas — hub único dos canais de atendimento (etapa 1a da unificação).
// Reúne WhatsApp e ConnectChat sob UM só menu, reusando as telas inteiras de cada
// canal (risco zero para as telas atuais, que seguem intactas). O seletor de canal
// aparece só quando o usuário tem acesso a mais de um; com um só, cai direto nele.
// Próxima sub-etapa (1b): fundir os dois numa LISTA só, com selo de canal — exige
// extrair o detalhe de cada tela, por isso vem num passo separado e validado.
export default function ConversasHub() {
  const { can } = usePermissions();
  const canWhatsapp = WHATSAPP_VIEW_PERMS.some((p) => can(p));
  const canConnectchat = can('comm.connectchat.read');

  const channels = [
    canWhatsapp && { value: 'whatsapp', label: 'WhatsApp' },
    canConnectchat && { value: 'connectchat', label: 'ConnectChat' },
  ].filter(Boolean);

  const [channel, setChannel] = useState(channels[0]?.value ?? 'whatsapp');

  return (
    <div className="flex flex-col" style={{ flex: 1, minHeight: 0 }}>
      {channels.length > 1 && (
        <div style={{ padding: 'var(--su-space-3) var(--su-space-4) 0', flexShrink: 0 }}>
          <SegmentedControl options={channels} value={channel} onChange={setChannel} />
        </div>
      )}
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        {channel === 'connectchat' ? <ConnectchatConversas /> : <WhatsappConversas />}
      </div>
    </div>
  );
}
