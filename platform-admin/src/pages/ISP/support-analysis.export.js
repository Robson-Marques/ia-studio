import { formatDate, formatInteger, SUPPORT_CATEGORY } from './support-analysis.constants';

export function buildSupportAnalysisMarkdown(analysis) {
  const evidence = analysis?.evidence || {};
  const report = analysis?.report || {};
  const orders = Array.isArray(evidence.orders) ? evidence.orders : [];
  const subjects = Array.isArray(evidence.connections) ? evidence.connections : [];
  const reviews = new Map((report.order_reviews || []).map((review) => [review.order_ref, review]));
  const ordersByRef = new Map(orders.map((order) => [order.evidence_ref, order]));
  const connectionNames = new Map(subjects.map((connection) => [connection.id, connection.name]));
  const monthStart = `${evidence.period?.year}-${String(evidence.period?.month || 1).padStart(2, '0')}-01`;
  const nextMonth = new Date(Date.UTC(Number(evidence.period?.year || 2026), Number(evidence.period?.month || 1), 1)).toISOString().slice(0, 10);
  const clients = new Map();
  for (const order of orders) {
    const key = `${order.connection_id}\u0000${order.id_cliente}`;
    const group = clients.get(key) || {
      connection_id: order.connection_id,
      connection_name: connectionNames.get(order.connection_id) || 'Conexão IXC',
      id_cliente: order.id_cliente,
      cliente_ref: order.cliente_ref,
      orders: [],
    };
    group.orders.push(order);
    clients.set(key, group);
  }
  const categories = Object.keys(SUPPORT_CATEGORY).map((category) => ({
    category,
    count: (report.subject_totals || []).filter((subject) => subject.categoria === category).reduce((sum, subject) => sum + Number(subject.quantidade || 0), 0),
  }));
  const lines = [
    `# Relatório mensal de suporte — ${monthName(evidence.period?.month)} de ${evidence.period?.year || 2026}${analysis.ixc_subject_id ? ` — ${analysis.ixc_subject_name || 'Assunto'} (#${analysis.ixc_subject_id})` : ' — todos os assuntos'}`,
    '',
    `- **Gerado em:** ${analysis.completed_at ? new Date(analysis.completed_at).toLocaleString('pt-BR') : 'data não registrada'}`,
    `- **Escopo:** ${analysis.ixc_subject_id ? `${analysis.ixc_subject_name || 'Assunto'} (ID ${analysis.ixc_subject_id}) na conexão ${connectionNames.get(analysis.ixc_connection_id) || 'IXC selecionada'}` : 'todos os assuntos encontrados nas conexões consultadas'}`,
    `- **Conexões IXC:** ${formatInteger(evidence.coverage?.connection_count)}`,
    `- **Assuntos consultados:** ${formatInteger(evidence.coverage?.subject_count)}`,
    `- **O.S. finalizadas no mês:** ${formatInteger(evidence.coverage?.monthly_order_count)}`,
    `- **O.S. anteriores na janela:** ${formatInteger(evidence.coverage?.lookback_order_count)} (${formatInteger(evidence.period?.lookback_days)} dias)` ,
    `- **Clientes com O.S. na coleta:** ${formatInteger(evidence.coverage?.client_count)}`,
    `- **Modelo de IA:** ${analysis.model || 'não utilizado'}`,
    '',
    '> Baseado em O.S. finalizadas por data de fechamento. Categorias são inferidas pelo nome do assunto. Coincidência temporal e reincidência não provam causa de cancelamento.',
    '',
    '## Resumo executivo',
    '',
    report.summary || 'A análise não retornou um resumo.',
    '',
    '## Volume por categoria',
    '',
    '| Categoria | O.S. finalizadas no mês |',
    '|---|---:|',
    ...categories.map((item) => `| ${mdCell(SUPPORT_CATEGORY[item.category])} | ${formatInteger(item.count)} |`),
    '',
    '## Volume por assunto e conexão',
    '',
    '| Conexão | ID do assunto | Assunto | Categoria | O.S. no mês |',
    '|---|---:|---|---|---:|',
    ...(report.subject_totals || []).map((subject) => `| ${mdCell(subject.connection_name)} | ${mdCell(subject.id_assunto)} | ${mdCell(subject.assunto)} | ${mdCell(SUPPORT_CATEGORY[subject.categoria] || subject.categoria)} | ${formatInteger(subject.quantidade)} |`),
    '',
    '## Cancelamentos e reincidências',
    '',
  ];
  const candidates = report.cancellation_candidates || [];
  if (!candidates.length) lines.push('Não foram encontrados assuntos classificados como cancelamento no mês.');
  for (const candidate of candidates) {
    const order = ordersByRef.get(candidate.cancellation_order_id);
    const aiCase = (report.cancellation_cases || []).find((item) => item.cliente_ref === candidate.cliente_ref && item.cancellation_order_ids?.includes(candidate.cancellation_order_id));
    const reason = aiCase?.documented_reasons?.find((item) => item.cancellation_order_id === candidate.cancellation_order_id)?.reason;
    lines.push(
      `### Cliente ${candidate.id_cliente} (${candidate.cliente_ref}) — O.S. ${order?.id || candidate.cancellation_order_id}`,
      '',
      `- **Conexão:** ${connectionNames.get(candidate.connection_id) || 'Conexão IXC'}`,
      `- **Assunto:** ${order?.assunto || 'não localizado'} (ID ${order?.id_assunto || candidate.cancellation_subject_id})`,
      `- **Fechamento:** ${formatDate(candidate.cancellation_date)}`,
      `- **Motivo registrado no texto:** ${reason || 'não localizado explicitamente'}`,
      `- **Hipóteses:** ${(aiCase?.hypotheses || []).join('; ') || 'nenhuma hipótese sustentada foi registrada'}`,
      `- **O.S. anteriores na janela:** ${formatInteger(candidate.preceding_order_ids?.length)}`,
    );
    for (const ref of candidate.preceding_order_ids || []) {
      const preceding = ordersByRef.get(ref);
      if (preceding) lines.push(`  - O.S. ${preceding.id} · ${formatDate(preceding.data_fechamento)} · ${preceding.assunto} · ${reviewLine(reviews.get(ref))}`);
    }
    lines.push('');
  }
  lines.push('## Padrões e achados da IA', '');
  const findings = report.findings || [];
  if (!findings.length) lines.push('Nenhum padrão adicional foi retornado pela IA.', '');
  for (const finding of findings) {
    lines.push(`### ${finding.title} (confiança ${finding.confidence || 'baixa'})`, '');
    if (finding.recorded_facts?.length) lines.push(`- **Fatos registrados:** ${finding.recorded_facts.join('; ')}`);
    if (finding.hypotheses?.length) lines.push(`- **Hipóteses:** ${finding.hypotheses.join('; ')}`);
    if (finding.evidence_ids?.length) lines.push(`- **Evidências:** ${finding.evidence_ids.map((ref) => orderLabel(ordersByRef.get(ref), ref)).join(', ')}`);
    lines.push('');
  }
  lines.push('## Linha do tempo completa por cliente e O.S.', '');
  for (const client of [...clients.values()].sort((a, b) => a.id_cliente.localeCompare(b.id_cliente, 'pt-BR', { numeric: true }))) {
    lines.push(`### Cliente ${client.id_cliente} (${client.cliente_ref})`, '', `**Conexão:** ${client.connection_name}`, '');
    client.orders.sort((a, b) => String(a.data_fechamento || '').localeCompare(String(b.data_fechamento || '')) || String(a.id).localeCompare(String(b.id), 'pt-BR', { numeric: true }));
    for (const order of client.orders) {
      const closed = isoDate(order.data_fechamento);
      const cohort = closed && closed >= monthStart && closed < nextMonth ? 'mês de referência' : 'janela anterior';
      const review = reviews.get(order.evidence_ref);
      lines.push(
        `#### O.S. ${order.id} — ${formatDate(order.data_fechamento)} (${cohort})`,
        '',
        `- **Assunto:** ${order.assunto} (ID ${order.id_assunto}) · ${SUPPORT_CATEGORY[order.categoria] || order.categoria}`,
        `- **Abertura / fechamento / data final:** ${formatDate(order.data_abertura)} / ${formatDate(order.data_fechamento)} / ${formatDate(order.data_final)}`,
        `- **Técnico / setor / ticket associado:** ${order.id_tecnico || 'não informado'} / ${order.setor || 'não informado'} / ${order.id_ticket || 'não informado'}`,
        `- **Referência de evidência:** ${order.evidence_ref}`,
        `- **Problema relatado:** ${review?.problem_reported || 'não identificado no registro textual'}`,
        `- **Ação registrada:** ${review?.actions_taken || 'não identificada no registro textual'}`,
        `- **Desfecho:** ${review?.outcome || 'não identificado no registro textual'}`,
        `- **Fatos extraídos:** ${review?.recorded_facts?.join('; ') || 'nenhum fato adicional extraído'}`,
        `- **Hipóteses:** ${review?.hypotheses?.join('; ') || 'nenhuma hipótese registrada'}`,
        `- **Confiança da análise:** ${review?.confidence || 'baixa'}${review?.review_status === 'not_returned' ? ' (a IA não devolveu ficha individual)' : ''}`,
        '',
      );
    }
  }
  const gaps = [
    ...(report.data_gaps || []),
    ...orders.filter((order) => !order.mensagem_sanitizada && !order.resposta_sanitizada).map((order) => `O.S. ${order.id} (${order.evidence_ref}) sem texto de mensagem/resposta no IXC.`),
  ];
  lines.push('## Lacunas e limites', '');
  if (gaps.length) lines.push(...[...new Set(gaps)].map((gap) => `- ${gap}`));
  else lines.push('A análise não registrou lacunas adicionais.', '');
  lines.push(
    '',
    '## Orientação para montar apresentação',
    '',
    'Transforme este relatório em uma apresentação executiva clara, com gráficos de volume por categoria/assunto, principais padrões, cancelamentos e reincidências, casos representativos e lacunas de informação. Compare os dados sem afirmar causalidade não comprovada. Cite os IDs de O.S. nas conclusões e diferencie sempre fatos registrados de hipóteses.',
    '',
  );
  return lines.join('\n');
}

function reviewLine(review) {
  if (!review) return 'análise individual não disponível';
  return [review.problem_reported, review.actions_taken, review.outcome].filter(Boolean).join(' → ') || 'sem síntese textual';
}

function orderLabel(order, fallback) { return order ? `O.S. ${order.id} (${order.evidence_ref})` : fallback; }
function mdCell(value) { return String(value ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ').trim(); }
function isoDate(value) {
  if (!value) return null;
  const text = String(value);
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : null;
}
function monthName(month) { return month ? new Date(2026, Number(month) - 1, 1).toLocaleDateString('pt-BR', { month: 'long' }) : 'mês não identificado'; }
