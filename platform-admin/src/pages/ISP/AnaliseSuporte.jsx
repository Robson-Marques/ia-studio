import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banner, Button, Card, ConfirmDialog, Field, Screen, Select, Spinner, useToast } from '@/components/ds';
import { usePermissions } from '../../hooks/usePermissions';
import { continueSupportAnalysis, deleteSupportAnalysis, generateSupportAnalysis, getSupportAnalysis, listSupportAnalyses, listSupportAnalysisSubjects } from '../../services/isp';
import SupportAnalysisHistory from './SupportAnalysisHistory';
import { formatSubjectName, monthLabel, REPORT_STATUS } from './support-analysis.constants';
import { buildSupportAnalysisJsonPayload } from './support-analysis.export';

const CURRENT_MONTH = Math.max(1, Math.min(12, new Date().getMonth() + 1));

export default function AnaliseSuporte() {
  const toast = useToast();
  const { can } = usePermissions();
  const [reports, setReports] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [month, setMonth] = useState(String(CURRENT_MONTH));
  const [scanScope, setScanScope] = useState('all');
  const [subjectOptions, setSubjectOptions] = useState([]);
  const [subjectCatalogLoaded, setSubjectCatalogLoaded] = useState(false);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [selectedSubjectKey, setSelectedSubjectKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const canRun = can('isp.support-analysis.run');
  const canDelete = can('isp.support-analysis.manage');

  const monthReports = useMemo(() => reports.filter((report) => report.year === 2026 && report.month === Number(month)), [reports, month]);
  const latestForMonth = monthReports[0] ?? null;
  const runningReport = monthReports.find((report) => ['QUEUED', 'RUNNING'].includes(report.status));
  const activeReport = monthReports.find((report) => report.id === selectedReportId) ?? runningReport ?? latestForMonth;
  const failedReportSelected = activeReport?.status === 'FAILED';
  const selectedSubject = subjectOptions.find((item) => JSON.stringify([item.connection_id, item.id]) === selectedSubjectKey);
  const scopeLocked = failedReportSelected;
  const savedSubjectKey = activeReport?.ixc_connection_id && activeReport?.ixc_subject_id
    ? JSON.stringify([activeReport.ixc_connection_id, activeReport.ixc_subject_id]) : '';
  const displayedScope = scopeLocked ? (savedSubjectKey ? 'subject' : 'all') : scanScope;
  const displayedSubjectKey = scopeLocked ? savedSubjectKey : selectedSubjectKey;
  const subjectMissing = displayedScope === 'subject' && displayedSubjectKey
    && !subjectOptions.some((item) => JSON.stringify([item.connection_id, item.id]) === displayedSubjectKey);

  const loadList = useCallback(async () => {
    const data = await listSupportAnalyses();
    setReports(data);
    return data;
  }, []);

  const loadDetail = useCallback(async (id) => {
    if (!id) { setAnalysis(null); return; }
    setAnalysis(await getSupportAnalysis(id));
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const data = await loadList();
        const current = data.find((item) => item.year === 2026 && item.month === CURRENT_MONTH) || data[0];
        if (mounted && current) {
          setMonth(String(current.month));
          setSelectedReportId(current.id);
          await loadDetail(current.id);
        }
      } catch (error) { if (mounted) toast.error(error.message); }
      finally { if (mounted) setLoading(false); }
    })();
    return () => { mounted = false; };
  }, [loadList, loadDetail, toast]);

  useEffect(() => {
    if (!activeReport) {
      if (analysis) setAnalysis(null);
      return;
    }
    if (analysis?.id === activeReport.id) return;
    loadDetail(activeReport.id).catch((error) => toast.error(error.message));
  }, [activeReport?.id, analysis?.id, loadDetail, toast]);

  useEffect(() => {
    if (!analysis || !['QUEUED', 'RUNNING'].includes(analysis.status)) return undefined;
    const timer = setInterval(async () => {
      try {
        const latest = await getSupportAnalysis(analysis.id);
        setAnalysis(latest);
        setReports((current) => current.map((report) => report.id === latest.id ? {
          ...report,
          status: latest.status,
          stage: latest.stage,
          progress_current: latest.progress_current,
          progress_total: latest.progress_total,
          progress_detail: latest.progress_detail,
        } : report));
        if (latest.status === 'COMPLETED' || latest.status === 'FAILED') await loadList();
      } catch (error) { toast.error(error.message); }
    }, 4000);
    return () => clearInterval(timer);
  }, [analysis?.id, analysis?.status, loadList, toast]);

  async function handleScopeChange(value) {
    setScanScope(value);
    if (value !== 'subject' || subjectCatalogLoaded || subjectsLoading) return;
    setSubjectsLoading(true);
    try {
      const subjects = await listSupportAnalysisSubjects();
      setSubjectOptions(subjects);
      setSubjectCatalogLoaded(true);
      if (subjects.length) setSelectedSubjectKey(JSON.stringify([subjects[0].connection_id, subjects[0].id]));
      else toast.info('Nenhum assunto foi encontrado nas conexões IXC ativas.');
    } catch (error) { toast.error(error.message); }
    finally { setSubjectsLoading(false); }
  }

  async function handleGenerate() {
    setStarting(true);
    try {
      const result = await generateSupportAnalysis({
        month: Number(month),
        lookback_days: 60,
        ...(scanScope === 'subject' && selectedSubject
          ? { ixc_connection_id: selectedSubject.connection_id, ixc_subject_id: selectedSubject.id }
          : {}),
      });
      setSelectedReportId(result.id);
      setAnalysis(result);
      await loadList();
      toast.success(`Coleta de ${monthLabel(month)} iniciada.`);
    } catch (error) { toast.error(error.message); }
    finally { setStarting(false); }
  }

  async function handleContinue() {
    if (!analysis || analysis.status !== 'FAILED') return;
    setContinuing(true);
    try {
      const result = await continueSupportAnalysis(analysis.id);
      setSelectedReportId(result.id);
      setAnalysis(result);
      await loadList();
      toast.success('Continuação da coleta iniciada.');
    } catch (error) { toast.error(error.message); }
    finally { setContinuing(false); }
  }

  async function handleDownload(reportId) {
    try {
      const full = analysis?.id === reportId ? analysis : await getSupportAnalysis(reportId);
      const payload = JSON.stringify(buildSupportAnalysisJsonPayload(full), null, 2);
      const url = URL.createObjectURL(new Blob([payload], { type: 'application/json;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `coleta-suporte-ixc-2026-${String(full.month).padStart(2, '0')}${subjectFileSuffix(full)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) { toast.error(error.message); }
  }

  function handleSelectSavedReport(report) {
    setMonth(String(report.month));
    setSelectedReportId(report.id);
  }

  async function handleDeleteSavedReport() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSupportAnalysis(deleteTarget.id);
      setReports((current) => current.filter((report) => report.id !== deleteTarget.id));
      if (analysis?.id === deleteTarget.id || selectedReportId === deleteTarget.id) {
        setAnalysis(null);
        setSelectedReportId(null);
      }
      toast.success('Análise excluída.');
      setDeleteTarget(null);
    } catch (error) { toast.error(error.message); }
    finally { setDeleting(false); }
  }

  const status = analysis ? REPORT_STATUS[analysis.status] : null;
  const monthOptions = Array.from({ length: CURRENT_MONTH }, (_, index) => index + 1);

  return (
    <Screen wide>
      <h1 style={{ margin: '0 0 12px', fontSize: 22, fontWeight: 650 }}>Análise mensal de suporte</h1>
      <Card>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', alignItems: 'end', gap: 10 }}>
          <Field label={<TipLabel tip="O histórico complementar consulta todos os assuntos por cliente, 60 dias antes de cada O.S. principal e até o fim da data local da coleta.">Mês de 2026</TipLabel>}>
            <Select value={month} disabled={scopeLocked} onChange={(event) => { setMonth(event.target.value); setSelectedReportId(null); }}>
              {monthOptions.map((item) => <option key={item} value={item}>{monthLabel(item)}</option>)}
            </Select>
          </Field>
          <Field label="Escopo">
            <Select value={displayedScope} disabled={scopeLocked || !canRun} onChange={(event) => handleScopeChange(event.target.value)}>
              <option value="all">Todos os assuntos</option>
              <option value="subject">Um assunto</option>
            </Select>
          </Field>
          {displayedScope === 'subject' && <Field label="Assunto">
            <Select value={displayedSubjectKey} disabled={scopeLocked || subjectsLoading || !canRun} onChange={(event) => setSelectedSubjectKey(event.target.value)}>
              {subjectsLoading && <option value="">Carregando assuntos…</option>}
              {!subjectsLoading && !subjectOptions.length && <option value="">Nenhum assunto disponível</option>}
              {subjectMissing && <option value={displayedSubjectKey}>{formatSubjectName(analysis?.ixc_subject_name) || 'Assunto salvo'}</option>}
              {subjectOptions.map((item) => <option key={`${item.connection_id}:${item.id}`} value={JSON.stringify([item.connection_id, item.id])}>{formatSubjectName(item.name)}</option>)}
            </Select>
          </Field>}
          <Button
            variant="primary"
            icon={failedReportSelected ? 'refresh' : 'download'}
            loading={failedReportSelected ? continuing : starting}
            disabled={!canRun || !!runningReport || subjectsLoading || (displayedScope === 'subject' && !selectedSubject && !scopeLocked)}
            onClick={failedReportSelected ? handleContinue : handleGenerate}
          >
            {failedReportSelected ? 'Continuar coleta' : displayedScope === 'subject' ? 'Coletar assunto' : 'Coletar O.S. do mês'}
          </Button>
        </div>
        {!canRun && <div style={{ marginTop: 8, color: 'hsl(var(--muted-foreground))', fontSize: 12 }}>Seu perfil pode consultar as coletas, mas não pode iniciar uma nova.</div>}
      </Card>

      {analysis?.status === 'FAILED' && <Card>
        <div style={{ display: 'flex', gap: '4px 10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <strong>Coleta de {monthLabel(analysis.month)} · {analysis.ixc_subject_id ? formatSubjectName(analysis.ixc_subject_name) || 'Assunto selecionado' : 'Todos os assuntos'}</strong>
          <span style={{ color: 'hsl(var(--muted-foreground))', fontSize: 12.5 }}>{analysis.progress_detail || 'A coleta foi interrompida.'}</span>
          <span style={{ marginLeft: 'auto' }}><Badge tone={status?.tone || 'neutral'}>{status?.label || analysis.status}</Badge></span>
        </div>
        <Banner tone="danger" title="A coleta não foi concluída" style={{ marginTop: 10 }}>
          {analysis.error_message || 'Confira a conexão IXC e a fila do worker. A coleta salva pode ser continuada acima.'}
        </Banner>
      </Card>}

      {loading && !reports.length
        ? <div style={{ display: 'grid', placeItems: 'center', padding: 24 }}><Spinner size="lg" /></div>
        : <SupportAnalysisHistory
          reports={reports}
          selectedId={activeReport?.id}
          loading={loading}
          canDelete={canDelete}
          onSelect={handleSelectSavedReport}
          onDelete={setDeleteTarget}
          onDownloadJson={handleDownload}
        />}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleDeleteSavedReport}
        loading={deleting}
        danger
        title="Excluir análise salva?"
        message="A análise e a coleta salva serão apagadas permanentemente do sistema. Esta ação não pode ser desfeita."
        confirmLabel="Excluir análise"
      />
    </Screen>
  );
}

function subjectFileSuffix(analysis) {
  return analysis?.ixc_subject_id
    ? `-assunto-${String(analysis.ixc_subject_id).replace(/[^a-zA-Z0-9_-]/g, '_')}`
    : '';
}

function TipLabel({ children, tip }) {
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
    {children}
    <span role="img" aria-label={tip} title={tip} tabIndex={0} style={{ cursor: 'help', fontSize: 12, opacity: 0.75 }}>ⓘ</span>
  </span>;
}
