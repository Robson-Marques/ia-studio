import React from 'react';
import { Badge, Button, Card } from '@/components/ds';
import { formatSubjectName, monthLabel, REPORT_STATUS } from './support-analysis.constants';

export default function SupportAnalysisHistory({ reports, selectedId, loading, onSelect, onDownloadMarkdown, onDownloadJson }) {
  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 650 }}>Análises salvas</h2>
        <span style={{ color: 'hsl(var(--muted-foreground))', fontSize: 12 }}>{reports.length}</span>
      </div>
      {!reports.length ? (
        <p style={{ margin: 0, color: 'hsl(var(--muted-foreground))', fontSize: 13 }}>
          {loading ? 'Carregando análises…' : 'Nenhuma análise salva ainda.'}
        </p>
      ) : (
        <div style={{ display: 'grid', gap: 6, maxHeight: 360, overflowY: 'auto', overscrollBehavior: 'contain' }}>
          {reports.map((report) => {
            const status = REPORT_STATUS[report.status] || { label: report.status, tone: 'neutral' };
            const subject = report.ixc_subject_id
              ? formatSubjectName(report.ixc_subject_name) || 'Assunto selecionado'
              : 'Todos os assuntos';
            const createdAt = report.created_at
              ? new Date(report.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
              : '';
            const selected = report.id === selectedId;
            const completed = report.status === 'COMPLETED';

            return (
              <div
                key={report.id}
                style={{
                  display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8,
                  padding: '7px 9px', borderRadius: 9,
                  border: `1px solid ${selected ? 'hsl(var(--primary))' : 'hsl(var(--border))'}`,
                  background: selected ? 'hsl(var(--muted) / 0.55)' : 'transparent',
                }}
              >
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(report)}
                  style={{
                    flex: '1 1 260px', minWidth: 0, display: 'flex', justifyContent: 'space-between',
                    alignItems: 'center', gap: 12, padding: 0, border: 0, background: 'transparent',
                    color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer',
                  }}
                >
                  <span style={{ minWidth: 0 }}>
                    <strong style={{ fontSize: 13 }}>{monthLabel(report.month)} · {subject}</strong>
                    {createdAt && <span style={{ display: 'block', color: 'hsl(var(--muted-foreground))', fontSize: 11.5, marginTop: 2 }}>{createdAt}</span>}
                  </span>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </button>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Button
                    icon="file-text"
                    title="Baixar relatório para apresentação (.md)"
                    aria-label={`Baixar relatório Markdown de ${monthLabel(report.month)} — ${subject}`}
                    disabled={!completed}
                    onClick={() => onDownloadMarkdown(report.id)}
                  >MD</Button>
                  <Button
                    icon="download"
                    title="Baixar dados completos para IA (JSON)"
                    aria-label={`Baixar relatório JSON de ${monthLabel(report.month)} — ${subject}`}
                    disabled={!completed}
                    onClick={() => onDownloadJson(report.id)}
                  >JSON</Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
