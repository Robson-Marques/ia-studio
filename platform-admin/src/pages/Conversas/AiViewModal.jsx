import React, { useEffect, useState } from 'react';
import { Modal, Badge, Button, EmptyState, Spinner, useToast } from '@/components/ds';
import { getAiViewForConnectchat, getAiViewForWhatsapp } from '../../services/ai-view';
import { formatDateTime } from '../../lib/format';

// AiViewModal — "o que a Nete fez nesta conversa". Read-only. Uma visão só, servida
// pelos dois canais (ConnectChat / WhatsApp) porque a Nete monta UM caso técnico
// por conversa (ai_technical_case) e aqui a gente mostra o que cabe ao operador:
// o problema que ela entendeu, as hipóteses (confirmadas/descartadas), as ações que
// ela tomou e as evidências que coletou. Não expõe tool-ids nem configurações.
//
// Em conversa sem caso técnico ainda (a Nete não interagiu ou foi só saudação),
// o modal aparece vazio com explicação — não é erro.

const STATUS_COPY = {
  INVESTIGATING: { tone: 'info', label: 'Investigando' },
  WAITING_CUSTOMER: { tone: 'warning', label: 'Aguardando cliente' },
  OBSERVING: { tone: 'info', label: 'Observando' },
  RESOLVED: { tone: 'success', label: 'Resolvido' },
  ESCALATED: { tone: 'warning', label: 'Encaminhado ao atendente' },
  CANCELED: { tone: 'neutral', label: 'Cancelado' },
};

const HYPOTHESIS_COPY = {
  POSSIBLE: { tone: 'info', label: 'Possível' },
  LIKELY: { tone: 'info', label: 'Provável' },
  CONFIRMED: { tone: 'success', label: 'Confirmada' },
  RULED_OUT: { tone: 'neutral', label: 'Descartada' },
};

const ACTION_COPY = {
  REQUESTED: { tone: 'info', label: 'Solicitada' },
  RUNNING: { tone: 'info', label: 'Em andamento' },
  COMPLETED: { tone: 'success', label: 'Concluída' },
  FAILED: { tone: 'danger', label: 'Falhou' },
  SKIPPED: { tone: 'neutral', label: 'Pulada' },
};

function Section({ title, children }) {
  return (
    <section style={{ marginBottom: '14px' }}>
      <h4 style={{ margin: 0, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.4, color: 'hsl(var(--muted-foreground))' }}>{title}</h4>
      <div style={{ marginTop: 8 }}>{children}</div>
    </section>
  );
}

function Row({ title, meta, badgeTone, badgeLabel, hint }) {
  return (
    <div style={{ padding: '8px 0', borderBottom: '1px solid hsl(var(--border) / 0.4)' }}>
      <div className="flex items-center justify-between gap-2">
        <span style={{ fontSize: 14, color: 'hsl(var(--foreground))' }}>{title}</span>
        {badgeLabel ? <Badge tone={badgeTone}>{badgeLabel}</Badge> : null}
      </div>
      {meta ? <div style={{ marginTop: 2, fontSize: 11, color: 'hsl(var(--muted-foreground))' }}>{meta}</div> : null}
      {hint ? <div style={{ marginTop: 4, fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>{hint}</div> : null}
    </div>
  );
}

export default function AiViewModal({ open, channel, conversationId, onClose }) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!open || !conversationId) return;
    setLoading(true);
    const loader = channel === 'whatsapp' ? getAiViewForWhatsapp : getAiViewForConnectchat;
    loader(conversationId)
      .then(setData)
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [open, channel, conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="O que a Nete fez nesta conversa"
      maxWidth={720}
      footer={<Button variant="secondary" onClick={onClose}>Fechar</Button>}
    >
      {loading && <div className="flex justify-center py-8"><Spinner /></div>}

      {!loading && !data && (
        <EmptyState
          icon="message"
          title="A Nete ainda não começou"
          description="Quando a Nete identificar um problema e começar a investigar, o que ela juntou e decidiu aparece aqui."
        />
      )}

      {!loading && data && (
        <>
          <Section title="Resumo">
            <div className="flex items-center justify-between gap-2">
              <strong style={{ fontSize: 14, color: 'hsl(var(--foreground))' }}>{data.reported_problem || 'Sem descrição registrada'}</strong>
              {STATUS_COPY[data.status] ? <Badge tone={STATUS_COPY[data.status].tone}>{STATUS_COPY[data.status].label}</Badge> : <Badge>{data.status}</Badge>}
            </div>
            <div style={{ marginTop: 6, fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>
              {data.problem_category ? `Categoria: ${data.problem_category}` : 'Categoria ainda não definida'}
              {' · '}
              {data.authenticated_scope ? 'cliente identificado' : 'cliente em identificação'}
              {' · '}
              aberto em {formatDateTime(data.opened_at)}
              {data.resolved_at ? ` · encerrado em ${formatDateTime(data.resolved_at)}` : ''}
            </div>
            {data.next_recommended_action ? (
              <p style={{ margin: '8px 0 0', fontSize: 13, color: 'hsl(var(--muted-foreground))' }}>Próximo passo sugerido: {data.next_recommended_action}</p>
            ) : null}
            {data.pending_question ? (
              <p style={{ margin: '8px 0 0', fontSize: 13, color: 'hsl(var(--warning))' }}>Aguardando resposta do cliente: {data.pending_question}</p>
            ) : null}
            {data.resolution_summary ? (
              <p style={{ margin: '8px 0 0', fontSize: 13, color: 'hsl(var(--muted-foreground))' }}>{data.resolution_summary}</p>
            ) : null}
          </Section>

          <Section title={`Hipóteses (${data.hypotheses.length})`}>
            {data.hypotheses.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'hsl(var(--muted-foreground))' }}>Nenhuma hipótese registrada até agora.</p>
            ) : data.hypotheses.map((h) => {
              const copy = HYPOTHESIS_COPY[h.state] || { tone: 'neutral', label: h.state };
              return <Row key={h.id} title={h.label} meta={h.rationale ? `motivo: ${h.rationale}` : null} badgeTone={copy.tone} badgeLabel={copy.label} />;
            })}
          </Section>

          <Section title={`Ações tomadas (${data.actions.length})`}>
            {data.actions.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'hsl(var(--muted-foreground))' }}>A Nete ainda não executou ações nesta conversa.</p>
            ) : data.actions.map((a) => {
              const copy = ACTION_COPY[a.status] || { tone: 'neutral', label: a.status };
              const when = a.completed_at || a.requested_at || a.created_at;
              return <Row key={a.id} title={a.action_type} meta={when ? formatDateTime(when) : null} badgeTone={copy.tone} badgeLabel={copy.label} hint={a.error || a.rationale} />;
            })}
          </Section>

          <Section title={`Evidência coletada (${data.evidence.length})`}>
            {data.evidence.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'hsl(var(--muted-foreground))' }}>Sem evidência técnica registrada até agora.</p>
            ) : data.evidence.map((e) => (
              <Row
                key={e.id}
                title={`${e.kind} · ${e.source}`}
                meta={e.observed_at ? `${formatDateTime(e.observed_at)} · confiança ${e.confidence.toLowerCase()}` : `confiança ${e.confidence.toLowerCase()}`}
                badgeTone={e.status === 'CONFIRMED' ? 'success' : e.status === 'STALE' ? 'warning' : 'info'}
                badgeLabel={e.status}
                hint={e.error}
              />
            ))}
          </Section>
        </>
      )}
    </Modal>
  );
}
