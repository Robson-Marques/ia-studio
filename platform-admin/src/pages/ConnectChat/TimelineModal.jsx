import React, { useEffect, useState } from 'react';
import { Modal, EmptyState, Timeline, Button, useToast, Spinner } from '@/components/ds';
import { getConnectchatTimeline } from '../../services/connectchat';
import { formatDateTime } from '../../lib/format';

// ConnectChat/TimelineModal — o histórico de atendimento da conversa (quem assumiu,
// transferiu, encerrou), igual ao do WhatsApp. Só leitura, sem campo — por isso Modal
// com o componente Timeline do DS. A trilha vem de comm_connectchat_attendance_events.

const EVENT_LABEL = {
  CLAIMED: 'Assumiu a conversa',
  RELEASED: 'Devolveu para o grupo',
  TRANSFERRED: 'Transferiu',
  CLOSED: 'Encerrou',
  REOPENED: 'Reabriu',
};

const ACTOR_LABEL = { USER: 'atendente', SYSTEM: 'sistema', BOT: 'IA' };

export default function TimelineModal({ open, conversation, onClose }) {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !conversation) return;
    setLoading(true);
    getConnectchatTimeline(conversation.id)
      .then(setItems)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [open, conversation?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Histórico do atendimento"
      maxWidth={640}
      footer={<Button variant="secondary" onClick={onClose}>Fechar</Button>}
    >
      {loading && (
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      )}

      {!loading && !items.length && (
        <EmptyState
          icon="history"
          title="Nada registrado ainda"
          description="Quando alguém assumir, transferir ou encerrar esta conversa, aparece aqui."
        />
      )}

      {!loading && items.length > 0 && (
        <Timeline
          items={items.map((ev) => ({
            title: EVENT_LABEL[ev.event_type] || ev.event_type,
            meta: [
              formatDateTime(ev.created_at),
              ACTOR_LABEL[ev.actor_type] || ev.actor_type,
              ev.reason ? `motivo: ${ev.reason}` : null,
            ].filter(Boolean).join(' · '),
          }))}
        />
      )}
    </Modal>
  );
}
