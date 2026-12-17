import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Banner, Card, EmptyState, Select } from '@/components/ds';
import { formatDate, formatInteger, SUPPORT_CATEGORY } from './support-analysis.constants';

const PAGE_SIZE = 20;

export default function SupportAnalysisDetails({ analysis, query }) {
  const [groupBy, setGroupBy] = useState('cliente');
  const [page, setPage] = useState(0);
  const evidence = analysis?.evidence;
  const report = analysis?.report;
  const orders = Array.isArray(evidence?.orders) ? evidence.orders : [];
  const sourceConnections = Array.isArray(evidence?.connections) ? evidence.connections : [];
  const connectionNames = useMemo(() => new Map(sourceConnections.map((connection) => [connection.id, connection.name])), [sourceConnections]);
  const orderByRef = new Map(orders.map((order) => [order.evidence_ref, order]));
  const orderReviewByRef = new Map((report?.order_reviews || []).map((review) => [review.order_ref, review]));
  const term = query.trim().toLowerCase();
  useEffect(() => { setPage(0); }, [term, groupBy]);

  const groups = useMemo(() => {
    const matching = orders.filter((order) => !term || [
      order.id, order.evidence_ref, order.id_cliente, order.cliente_ref, order.id_assunto,
      order.assunto, order.categoria, order.data_abertura, order.data_fechamento,
      order.mensagem_sanitizada, order.resposta_sanitizada,
    ].some((value) => String(value ?? '').toLowerCase().includes(term)));
    const byKey = new Map();
    for (const order of matching) {
      const dateKey = activityDate(order, evidence?.period);
      const key = groupBy === 'cliente'
        ? `${order.connection_id}:${order.id_cliente}`
        : `${order.connection_id}:${dateKey || 'data-ausente'}`;
      const group = byKey.get(key) || {
        key,
        title: groupBy === 'cliente' ? `Cliente ${order.id_cliente}` : formatDate(dateKey || order.data_abertura || order.data_fechamento),
        subtitle: `${connectionNames.get(order.connection_id) || 'Conexão IXC'} · ${groupBy === 'cliente' ? order.cliente_ref : 'O.S. com marco no mês'}`,
        orders: [],
      };
      group.orders.push(order);
      byKey.set(key, group);
    }
    return [...byKey.values()].sort((a, b) => {
      if (groupBy === 'cliente') return a.title.localeCompare(b.title, 'pt-BR', { numeric: true });
      return b.key.localeCompare(a.key);
    });
  }, [orders, term, groupBy, connectionNames, evidence?.period]);

  if (!analysis) return null;
  if (!evidence || !report) {
    return <Card><EmptyState icon="file-text" title="O relatório ainda está sendo preparado" description={analysis.progress_detail || 'A coleta pode levar alguns minutos.'} /></Card>;
  }

  const pageCount = Math.max(1, Math.ceil(groups.length / PAGE_SIZE));
  const visibleGroups = groups.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const findings = Array.isArray(report.findings) ? report.findings : [];
  const cancellationCases = Array.isArray(report.cancellation_cases) ? report.cancellation_cases : [];
  const orderReviews = Array.isArray(report.order_reviews) ? report.order_reviews : [];
  const reviewedOrderCount = orderReviews.filter((review) => review.review_status === 'analyzed').length;
  const subjectTotals = Array.isArray(report.subject_totals) ? report.subject_totals : [];
  const cancellationCandidates = Array.isArray(report.cancellation_candidates) ? report.cancellation_candidates : [];
  const categoryTotals = ['CANCELAMENTO', 'RETIRADA_MATERIAL', 'SINCRONIZACAO', 'SUPORTE', 'OUTROS'].map((category) => ({
    category,
    quantity: subjectTotals.filter((subject) => subject.categoria === category).reduce((sum, subject) => sum + Number(subject.quantidade || 0), 0),
  }));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
        <Metric label="O.S. no mês" value={evidence.coverage?.monthly_order_count} />
        <Metric label="O.S. na janela anterior" value={evidence.coverage?.lookback_order_count} />
        <Metric label="Clientes agrupados" value={evidence.coverage?.client_count} />
        <Metric label="Assuntos consultados" value={evidence.coverage?.subject_count} />
        <Metric label="O.S. com análise individual" value={reviewedOrderCount} />
      </div>

      <Card>
        <h2 style={heading}>Resumo da IA</h2>
        <p style={{ margin: 0, lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{report.summary}</p>
        {report.data_gaps?.length > 0 && (
          <Banner tone="warning" title="Limitações registradas" style={{ marginTop: 14 }}>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{report.data_gaps.map((gap, index) => <li key={index}>{gap}</li>)}</ul>
          </Banner>
        )}
      </Card>

      <Card>
        <h2 style={heading}>Ordens por categoria</h2>
        <p style={{ ...muted, marginTop: -6 }}>O.S. abertas, fechadas, alteradas ou com agenda/prazo no mês; categoria pelo nome do assunto.</p>
        <div style={{ display: 'grid', gap: 8 }}>
          {categoryTotals.map((item) => (
            <div key={item.category} style={rowStyle}>
              <Badge tone={item.category === 'CANCELAMENTO' ? 'warning' : 'neutral'}>{SUPPORT_CATEGORY[item.category]}</Badge>
              <span />
              <strong>{formatInteger(item.quantity)}</strong>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <h2 style={heading}>Ordens por assunto</h2>
        <p style={{ ...muted, marginTop: -6 }}>A lista inclui todos os assuntos encontrados nas conexões consultadas, mesmo os sem O.S. no mês.</p>
        {!subjectTotals.length ? <p style={muted}>Nenhuma O.S. com atividade no mês.</p> : (
          <div style={{ display: 'grid', gap: 8 }}>
            {subjectTotals.map((subject) => (
              <div key={`${subject.connection_id}:${subject.id_assunto}`} style={rowStyle}>
                <div><div style={{ fontWeight: 600 }}>{subject.assunto}</div><div style={muted}>{subject.connection_name} · assunto {subject.id_assunto}</div></div>
                <Badge tone={subject.categoria === 'CANCELAMENTO' ? 'warning' : 'neutral'}>{SUPPORT_CATEGORY[subject.categoria] || subject.categoria}</Badge>
                <strong>{formatInteger(subject.quantidade)}</strong>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h2 style={heading}>Cancelamentos e reincidência</h2>
        <p style={muted}>A categoria é inferida pelo nome do assunto. Reincidência mostra O.S. finalizadas do mesmo cliente anteriores ao fechamento; coincidência temporal não prova causa.</p>
        {!cancellationCandidates.length ? <p style={muted}>Nenhum assunto identificado como cancelamento neste mês.</p> : (
          <div style={{ display: 'grid', gap: 10 }}>
            {cancellationCandidates.map((candidate) => {
              const cancellation = orderByRef.get(candidate.cancellation_order_id);
              const aiCase = cancellationCases.find((item) => item.cliente_ref === candidate.cliente_ref && item.cancellation_order_ids?.includes(candidate.cancellation_order_id));
              const precedingOrders = (candidate.preceding_order_ids || [])
                .map((ref) => orderByRef.get(ref))
                .filter(Boolean)
                .sort((a, b) => String(b.data_fechamento || '').localeCompare(String(a.data_fechamento || '')));
              const contracts = (evidence.customer_contracts || []).filter((contract) => contract.cliente_ref === candidate.cliente_ref);
              return (
                <div key={candidate.cancellation_order_id} style={caseStyle}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                    <strong>Cliente {candidate.id_cliente} · O.S. {cancellation?.id || candidate.cancellation_order_id}</strong>
                    <Badge tone="warning">{formatDate(candidate.cancellation_date)}</Badge>
                  </div>
                  <div style={muted}>{connectionNames.get(candidate.connection_id) || 'Conexão IXC'} · {cancellation?.assunto} · {candidate.preceding_order_ids?.length || 0} O.S. anteriores na janela</div>
                  <div style={{ marginTop: 8 }}><strong>Motivo registrado:</strong> {aiCase?.documented_reasons?.find((item) => item.cancellation_order_id === candidate.cancellation_order_id)?.reason || 'Não localizado explicitamente no texto desta O.S.'}</div>
                  {!!contracts.length && <div style={{ ...muted, marginTop: 6 }}><strong>Contrato na data da coleta:</strong> {contracts.map((contract) => `${contract.plan_name || 'Plano não informado'} · status ${contract.contract_status || '—'} · internet ${contract.internet_status || '—'}`).join('; ')}. É um snapshot atual, não o histórico do cancelamento.</div>}
                  {aiCase?.hypotheses?.length > 0 && <div style={{ marginTop: 6 }}><strong>Hipóteses da IA:</strong> {aiCase.hypotheses.join(' · ')}</div>}
                  {!!precedingOrders.length && <div style={{ ...muted, marginTop: 6 }}>
                    <strong>O.S. anteriores mais recentes:</strong> {precedingOrders.slice(0, 10).map((order) => `${order.id} · ${formatDate(order.data_fechamento)} · ${order.assunto}`).join('; ')}
                    {precedingOrders.length > 10 ? `; +${precedingOrders.length - 10} no JSON` : ''}
                  </div>}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {!!findings.length && <Card>
        <h2 style={heading}>Padrões e achados</h2>
        <div style={{ display: 'grid', gap: 10 }}>
          {findings.map((finding, index) => (
            <div key={`${finding.title}:${index}`} style={caseStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><strong>{finding.title}</strong><Badge tone={finding.confidence === 'alta' ? 'success' : finding.confidence === 'media' ? 'warning' : 'neutral'}>Confiança {finding.confidence}</Badge></div>
              {!!finding.recorded_facts?.length && <div style={{ marginTop: 6, lineHeight: 1.55 }}><strong>Registrado:</strong> {finding.recorded_facts.join(' · ')}</div>}
              {!!finding.hypotheses?.length && <div style={{ marginTop: 6, lineHeight: 1.55 }}><strong>Hipóteses:</strong> {finding.hypotheses.join(' · ')}</div>}
              {!!finding.evidence_ids?.length && <div style={{ ...muted, marginTop: 6 }}>Evidências: {finding.evidence_ids.map((ref) => orderByRef.get(ref)?.id || ref).join(', ')}</div>}
            </div>
          ))}
        </div>
      </Card>}

      <Card>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div><h2 style={{ ...heading, marginBottom: 4 }}>Evidências agrupadas</h2><div style={muted}>Inclui o mês e a janela anterior; cada referência combina conexão e ID da O.S.</div></div>
          <Select aria-label="Agrupar O.S." value={groupBy} onChange={(event) => { setGroupBy(event.target.value); setPage(0); }}>
            <option value="cliente">Agrupar por cliente</option><option value="data">Agrupar por data</option>
          </Select>
        </div>
        {!groups.length ? <EmptyState icon="search" title="Nenhuma evidência encontrada" description="Ajuste o filtro de cliente, assunto ou O.S." /> : (
          <div style={{ display: 'grid', gap: 10, marginTop: 14 }}>
            {visibleGroups.map((group) => (
              <div key={group.key} style={caseStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}><div><strong>{group.title}</strong><div style={muted}>{group.subtitle}</div></div><Badge>{group.orders.length} O.S.</Badge></div>
                <div style={{ display: 'grid', gap: 6 }}>
                  {group.orders.slice(0, 15).map((order) => {
                    const review = orderReviewByRef.get(order.evidence_ref);
                    return (
                      <div key={order.evidence_ref} style={{ ...caseStyle, padding: 10 }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px', alignItems: 'center', fontSize: 12.5 }}>
                          <strong>O.S. {order.id}</strong><span>{formatDate(activityDate(order, evidence.period) || order.data_fechamento || order.data_abertura)}</span><span>{order.assunto} (assunto {order.id_assunto})</span><span>{SUPPORT_CATEGORY[order.categoria] || order.categoria}</span>
                          {review?.review_status === 'not_returned' && <Badge tone="warning">Resumo individual indisponível</Badge>}
                        </div>
                        {review?.problem_reported && <div style={{ marginTop: 7 }}><strong>Problema:</strong> {review.problem_reported}</div>}
                        {review?.actions_taken && <div style={{ marginTop: 4 }}><strong>Ação registrada:</strong> {review.actions_taken}</div>}
                        {review?.outcome && <div style={{ marginTop: 4 }}><strong>Desfecho:</strong> {review.outcome}</div>}
                        {!!order.lifecycle_timeline?.length && <details style={{ marginTop: 6 }}><summary style={{ cursor: 'pointer', color: 'hsl(var(--muted-foreground))', fontSize: 12 }}>Marcos de data registrados</summary><div style={{ ...muted, marginTop: 5 }}>{order.lifecycle_timeline.map((item) => `${item.source_field}: ${item.timestamp}`).join(' · ')}</div></details>}
                        {!!review?.recorded_facts?.length && <div style={{ ...muted, marginTop: 5 }}><strong>Fatos no registro:</strong> {review.recorded_facts.join(' · ')}</div>}
                        {!!review?.hypotheses?.length && <div style={{ ...muted, marginTop: 5 }}><strong>Hipóteses:</strong> {review.hypotheses.join(' · ')}</div>}
                        <details style={{ marginTop: 8 }}>
                          <summary style={{ cursor: 'pointer', color: 'hsl(var(--muted-foreground))', fontSize: 12 }}>Ver textos da O.S. (com dados pessoais reconhecidos removidos)</summary>
                          <div style={{ display: 'grid', gap: 8, marginTop: 8, fontSize: 12.5 }}>
                            <div><strong>Mensagem:</strong><div style={sourceTextStyle}>{order.mensagem_sanitizada || 'Sem mensagem registrada.'}</div></div>
                            <div><strong>Resposta:</strong><div style={sourceTextStyle}>{order.resposta_sanitizada || 'Sem resposta registrada.'}</div></div>
                          </div>
                        </details>
                      </div>
                    );
                  })}
                  {group.orders.length > 15 && <div style={muted}>{group.orders.length - 15} O.S. adicionais neste grupo. Baixe o JSON para consultar a lista integral.</div>}
                </div>
              </div>
            ))}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={muted}>{formatInteger(groups.length)} grupos · página {page + 1} de {pageCount}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))} style={pagerButton}>Anterior</button>
                <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} style={pagerButton}>Próxima</button>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function activityDate(order, period) {
  const start = period?.start;
  const end = period?.end_exclusive;
  const milestones = Array.isArray(order.lifecycle_timeline) ? order.lifecycle_timeline : [];
  const inPeriod = milestones.filter((item) => {
    const date = isoDate(item.timestamp);
    return date && start && end && date >= start && date < end;
  });
  if (inPeriod.length) return isoDate(inPeriod[inPeriod.length - 1].timestamp);
  return isoDate(order.data_fechamento) || isoDate(order.ultima_atualizacao) || isoDate(order.data_abertura)
    || isoDate(order.data_agenda) || null;
}

function isoDate(value) {
  if (!value) return null;
  const text = String(value);
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}

function Metric({ label, value }) {
  return <Card><div style={muted}>{label}</div><div style={{ fontSize: 23, fontWeight: 700, marginTop: 4 }}>{formatInteger(value)}</div></Card>;
}

const heading = { fontSize: 16, margin: '0 0 12px', fontWeight: 650 };
const muted = { fontSize: 12.5, color: 'hsl(var(--muted-foreground))' };
const rowStyle = { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto auto', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid hsl(var(--border))' };
const caseStyle = { border: '1px solid hsl(var(--border))', borderRadius: 12, padding: 12, background: 'hsl(var(--card) / 0.45)' };
const sourceTextStyle = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 4, color: 'hsl(var(--muted-foreground))', maxHeight: 260, overflow: 'auto' };
const pagerButton = { border: '1px solid hsl(var(--border))', borderRadius: 9, padding: '7px 10px', background: 'transparent', color: 'hsl(var(--foreground))', cursor: 'pointer' };
