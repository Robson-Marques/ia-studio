import React from 'react';
import { Badge, Button, Card, IconButton } from '@/components/ds';
import { formatSubjectName, monthLabel, REPORT_STATUS, supportAnalysisIsStale, supportAnalysisProgress } from './support-analysis.constants';

export default function SupportAnalysisHistory({ reports, selectedId, loading, canDelete, onSelect, onDelete, onDownloadMarkdown, onDownloadJson }) {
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
        <div style={{ display: 'grid', gap: 6, minWidth: 0, overflow: 'visible' }}>
          {reports.map((report) => {
            const stale = supportAnalysisIsStale(report);
            const status = stale ? { label: 'Sem atualização', tone: 'danger' }
              : REPORT_STATUS[report.status] || { label: report.status, tone: 'neutral' };
            const subject = report.ixc_subject_id
              ? formatSubjectName(report.ixc_subject_name) || 'Assunto selecionado'
              : 'Todos os assuntos';
            const createdAt = report.created_at
              ? new Date(report.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
              : '';
            const selected = report.id === selectedId;
            const completed = report.status === 'COMPLETED';
            const active = report.status === 'QUEUED' || report.status === 'RUNNING';
            const progress = supportAnalysisProgress(report);
            const progressLabel = ['FINANCIAL_SCAN', 'RELATED_ORDER_SCAN'].includes(String(report.stage || '').toUpperCase())
              ? `${progress.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
              : `${progress}%`;
            const deletable = active || report.status === 'COMPLETED' || report.status === 'FAILED';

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
                    <strong style={{ fontSize: 13 }}>{monthLabel(report.month, report.year)} · {subject}</strong>
                    <span style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '3px 10px', color: 'hsl(var(--muted-foreground))', fontSize: 11.5, marginTop: 2 }}>
                      {createdAt && <span>{createdAt}</span>}
                      {active && <span title={report.progress_detail || 'Percentual aproximado pelo avanço das etapas e dos lotes concluídos.'} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span role="progressbar" aria-label={`Progresso aproximado de ${monthLabel(report.month, report.year)} — ${subject}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} style={{ display: 'inline-block', width: 94, height: 5, borderRadius: 99, background: 'hsl(var(--muted))', overflow: 'hidden', verticalAlign: 'middle' }}>
                          <span style={{ display: 'block', width: `${progress}%`, height: '100%', borderRadius: 99, background: 'hsl(var(--primary))', transition: 'width 300ms ease' }} />
                        </span>
                        <span>{progressLabel}</span>
                      </span>}
                    </span>
                  </span>
                  <Badge tone={status.tone}>{status.label}</Badge>
                </button>
                <div style={{ display: 'flex', gap: 6, flex: '0 0 auto' }}>
                  <Button
                    icon="file-text"
                    title="Baixar o relatório da IA em Markdown"
                    aria-label={`Baixar relatório Markdown de ${monthLabel(report.month, report.year)} — ${subject}`}
                    disabled={!completed || !report.has_ai_report}
                    onClick={() => onDownloadMarkdown(report.id)}
                  >MD</Button>
                  <Button
                    icon="download"
                    title="Baixar coleta completa do IXC (JSON)"
                    aria-label={`Baixar coleta JSON de ${monthLabel(report.month, report.year)} — ${subject}`}
                    disabled={!completed}
                    onClick={() => onDownloadJson(report.id)}
                  >JSON</Button>
                  {canDelete && deletable && <IconButton
                    icon="trash"
                    size="sm"
                    variant="ghost"
                    title={active ? 'Cancelar e excluir esta análise' : 'Excluir esta análise salva'}
                    label={`${active ? 'Cancelar e excluir' : 'Excluir'} análise de ${monthLabel(report.month, report.year)} — ${subject}`}
                    style={{ color: 'hsl(var(--destructive))' }}
                    onClick={() => onDelete(report)}
                  />}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
