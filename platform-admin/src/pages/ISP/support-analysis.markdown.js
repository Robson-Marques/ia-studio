import { formatSubjectName, monthLabel } from './support-analysis.constants';

export function buildSupportAnalysisMarkdown(analysis) {
  const report = analysis?.report;
  const summary = typeof report?.summary === 'string' ? report.summary.trim() : '';
  if (!summary) throw new Error('Esta análise salva não tem relatório de IA para baixar.');
  const subject = analysis.ixc_subject_id
    ? formatSubjectName(analysis.ixc_subject_name) || 'Assunto selecionado'
    : 'Todos os assuntos';
  const metadata = [
    `- Mês: ${monthLabel(analysis.month, analysis.year)}`,
    `- Escopo: ${subject}`,
    `- Modelo: ${report.model || analysis.requested_model || 'não informado'}`,
    `- Esforço: ${report.reasoning_effort || analysis.reasoning_effort || 'padrão do provedor'}`,
  ];
  return [
    `# Análise de suporte — ${monthLabel(analysis.month, analysis.year)}`,
    '',
    ...metadata,
    '',
    '## Relatório da IA',
    '',
    summary,
    '',
    '## Dados originais',
    '',
    'A coleta íntegra e auditável do IXC permanece no arquivo JSON da mesma análise. Este relatório textual não substitui nem altera o JSON.',
    '',
  ].join('\n');
}
