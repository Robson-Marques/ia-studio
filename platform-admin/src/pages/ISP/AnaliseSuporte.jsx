import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Banner, Button, Card, ConfirmDialog, Field, Input, Screen, Select, Spinner, useToast } from '@/components/ds';
import { usePermissions } from '../../hooks/usePermissions';
import { continueSupportAnalysis, deleteSupportAnalysis, generateSupportAnalysis, getSupportAnalysis, listSupportAnalyses, listSupportAnalysisSubjects } from '../../services/isp';
import { discoverConnection, getCodexModels, listConnections } from '../../services/integrations';
import SupportAnalysisHistory from './SupportAnalysisHistory';
import { formatSubjectName, monthLabel, REPORT_STATUS, supportAnalysisIsStale } from './support-analysis.constants';
import { buildSupportAnalysisJsonPayload } from './support-analysis.export';
import { buildSupportAnalysisMarkdown } from './support-analysis.markdown';

const CURRENT_MONTH = Math.max(1, Math.min(12, new Date().getMonth() + 1));
const CURRENT_YEAR = new Date().getFullYear();

export default function AnaliseSuporte() {
  const toast = useToast();
  const { can } = usePermissions();
  const [reports, setReports] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [year, setYear] = useState(String(CURRENT_YEAR));
  const [month, setMonth] = useState(String(CURRENT_MONTH));
  const [scanScope, setScanScope] = useState('all');
  const [subjectOptions, setSubjectOptions] = useState([]);
  const [subjectCatalogLoaded, setSubjectCatalogLoaded] = useState(false);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [selectedSubjectKey, setSelectedSubjectKey] = useState('');
  const [aiConnections, setAiConnections] = useState([]);
  const [connectionsLoading, setConnectionsLoading] = useState(true);
  const [selectedConnectionId, setSelectedConnectionId] = useState('');
  const [modelOptions, setModelOptions] = useState([]);
  const [modelLoading, setModelLoading] = useState(false);
  const [model, setModel] = useState('');
  const [reasoningEffort, setReasoningEffort] = useState('low');
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const canRun = can('isp.support-analysis.run');
  const canDelete = can('isp.support-analysis.manage');

  const monthReports = useMemo(() => reports.filter((report) => report.year === Number(year) && report.month === Number(month)), [reports, year, month]);
  const latestForMonth = monthReports[0] ?? null;
  const runningReport = monthReports.find((report) => ['QUEUED', 'RUNNING'].includes(report.status) && !supportAnalysisIsStale(report));
  const staleActiveReport = monthReports.find((report) => supportAnalysisIsStale(report));
  const selectedSavedReport = monthReports.find((report) => report.id === selectedReportId);
  const activeReport = runningReport ?? staleActiveReport ?? selectedSavedReport ?? latestForMonth;
  const failedReportSelected = activeReport?.status === 'FAILED';
  const staleReportSelected = supportAnalysisIsStale(activeReport);
  const resumableReportSelected = failedReportSelected || staleReportSelected;
  const collectionNeedsRestart = resumableReportSelected
    && (Number(activeReport?.lookback_days) !== 30 || analysis?.evidence?.schema_version !== '5.0');
  const selectedSubject = subjectOptions.find((item) => JSON.stringify([item.connection_id, item.id]) === selectedSubjectKey);
  const scopeLocked = resumableReportSelected;
  const savedSubjectKey = activeReport?.ixc_connection_id && activeReport?.ixc_subject_id
    ? JSON.stringify([activeReport.ixc_connection_id, activeReport.ixc_subject_id]) : '';
  const displayedScope = scopeLocked ? (savedSubjectKey ? 'subject' : 'all') : scanScope;
  const displayedSubjectKey = scopeLocked ? savedSubjectKey : selectedSubjectKey;
  const subjectMissing = displayedScope === 'subject' && displayedSubjectKey
    && !subjectOptions.some((item) => JSON.stringify([item.connection_id, item.id]) === displayedSubjectKey);
  const savedAiSettings = Boolean(activeReport?.ai_connection_id && (activeReport?.requested_model || activeReport?.model));
  const aiSettingsLocked = ['QUEUED', 'RUNNING'].includes(activeReport?.status) || (resumableReportSelected && savedAiSettings);
  const displayedConnectionId = aiSettingsLocked ? activeReport?.ai_connection_id || selectedConnectionId : selectedConnectionId;
  const selectedConnection = aiConnections.find((item) => item.id === displayedConnectionId);
  const displayedModel = aiSettingsLocked ? activeReport?.requested_model || activeReport?.model || model : model;
  const canSetEffort = selectedConnection?.provider_key === 'codex-cli'
    || (selectedConnection?.provider_key === 'openai' && /^(gpt-[56]|o\d)/i.test(displayedModel || ''));
  const canSetExtraHigh = selectedConnection?.provider_key === 'codex-cli'
    || (selectedConnection?.provider_key === 'openai'
      && (/^gpt-6(?:[.-]|$)/i.test(displayedModel || '') || /^gpt-5\.(?:[4-9]|[1-9]\d)(?:[.-]|$)/i.test(displayedModel || '')));
  const displayedEffort = aiSettingsLocked ? activeReport?.reasoning_effort || reasoningEffort : reasoningEffort;
  const effortOptions = canSetEffort
    ? [
      { value: 'low', label: 'Baixo' },
      { value: 'medium', label: 'Médio' },
      { value: 'high', label: 'Alto' },
      ...(canSetExtraHigh ? [{ value: 'xhigh', label: 'Extra alto' }] : []),
    ]
    : [{ value: 'unavailable', label: 'Não disponível para este modelo' }];
  const selectedEffort = effortOptions.some((option) => option.value === displayedEffort)
    ? displayedEffort : canSetEffort ? 'low' : undefined;
  const effortSelectValue = selectedEffort || 'unavailable';
  const requestedModel = displayedModel?.trim() || '';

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
        const current = data.find((item) => item.year === CURRENT_YEAR && item.month === CURRENT_MONTH) || data[0];
        if (mounted && current) {
          setYear(String(current.year));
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
    let mounted = true;
    setConnectionsLoading(true);
    listConnections()
      .then(({ items }) => {
        if (!mounted) return;
        const available = items.filter((connection) => connection.status === 'ACTIVE'
          && ['openai', 'anthropic', 'openrouter', 'groq', 'deepseek', 'mistral', 'azure-openai', 'cohere', 'codex-cli'].includes(connection.provider_key));
        setAiConnections(available);
        setSelectedConnectionId((current) => available.some((connection) => connection.id === current)
          ? current : available[0]?.id || '');
      })
      .catch((error) => { if (mounted) toast.error(error.message); })
      .finally(() => { if (mounted) setConnectionsLoading(false); });
    return () => { mounted = false; };
  }, [toast]);

  useEffect(() => {
    const connection = aiConnections.find((item) => item.id === displayedConnectionId);
    if (!connection) {
      setModelOptions([]);
      setModel('');
      return undefined;
    }
    let mounted = true;
    setModelLoading(true);
    setModelOptions([]);
    const config = connection.config && typeof connection.config === 'object' ? connection.config : {};
    const configuredModel = typeof config.default_model === 'string' && config.default_model ? config.default_model
      : typeof config.model === 'string' && config.model ? config.model
        : connection.provider_key === 'codex-cli' ? 'default'
          : connection.provider_key === 'openai' ? 'gpt-4o-mini'
            : connection.provider_key === 'anthropic' ? 'claude-3-5-haiku' : '';
    const configuredEffort = ['low', 'medium', 'high', 'xhigh'].includes(config.default_reasoning_effort)
      ? config.default_reasoning_effort : 'low';
    setReasoningEffort(configuredEffort);
    if (!['codex-cli', 'openai', 'anthropic'].includes(connection.provider_key)) {
      setModel(configuredModel);
      setModelLoading(false);
      return undefined;
    }
    const request = connection.provider_key === 'codex-cli'
      ? getCodexModels(connection.id).then((result) => result?.models || [])
      : discoverConnection(connection.id).then((resources) => (resources || [])
        .filter((resource) => resource.kind === 'model' && !/(embedding|whisper|transcri|moderation|dall-e|tts)/i.test(resource.id))
        .map((resource) => ({ value: resource.id, label: resource.name || resource.id })));
    request.then((available) => {
      if (!mounted) return;
      const discovered = Array.isArray(available) ? available : [];
      const fallback = connection.provider_key === 'codex-cli' ? [{ value: 'default', label: 'Padrão da conta ChatGPT' }] : [];
      const options = discovered.length ? discovered : fallback;
      if (configuredModel && !options.some((option) => option.value === configuredModel)) {
        options.push({ value: configuredModel, label: `${configuredModel} · padrão da conexão` });
      }
      setModelOptions(options);
      const economical = options.find((option) => /mini|nano|haiku|flash/i.test(`${option.value} ${option.label}`));
      setModel(options.some((option) => option.value === configuredModel)
        ? configuredModel : economical?.value || options[0]?.value || configuredModel);
    }).catch((error) => {
      if (!mounted) return;
      setModelOptions([]);
      setModel(configuredModel);
      toast.error(error.message);
    }).finally(() => { if (mounted) setModelLoading(false); });
    return () => { mounted = false; };
  }, [aiConnections, displayedConnectionId, toast]);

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
          updated_at: latest.updated_at,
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
      const effectiveScope = scopeLocked ? (savedSubjectKey ? 'subject' : 'all') : scanScope;
      const selectedSubjectIds = effectiveScope === 'subject'
        ? (scopeLocked && activeReport?.ixc_connection_id && activeReport?.ixc_subject_id
          ? { connection_id: activeReport.ixc_connection_id, id: activeReport.ixc_subject_id }
          : selectedSubject ? { connection_id: selectedSubject.connection_id, id: selectedSubject.id } : null)
        : null;
      const result = await generateSupportAnalysis({
        year: Number(year),
        month: Number(month),
        connection_id: displayedConnectionId,
        model: requestedModel,
        ...(selectedEffort ? { reasoning_effort: selectedEffort } : {}),
        ...(selectedSubjectIds
          ? { ixc_connection_id: selectedSubjectIds.connection_id, ixc_subject_id: selectedSubjectIds.id }
          : {}),
      });
      setSelectedReportId(result.id);
      setAnalysis(result);
      await loadList();
      toast.success(`Análise de ${monthLabel(month, year)} iniciada.`);
    } catch (error) { toast.error(error.message); }
    finally { setStarting(false); }
  }

  async function handleContinue() {
    if (!analysis || (analysis.status !== 'FAILED' && !supportAnalysisIsStale(analysis))) return;
    if (failedReportSelected && collectionNeedsRestart) {
      await handleGenerate();
      return;
    }
    setContinuing(true);
    try {
      const result = await continueSupportAnalysis(analysis.id, savedAiSettings ? {} : {
        connection_id: displayedConnectionId,
        model: requestedModel,
        ...(selectedEffort ? { reasoning_effort: selectedEffort } : {}),
      });
      setSelectedReportId(result.id);
      setAnalysis(result);
      await loadList();
      toast.success('Continuação da análise iniciada.');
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
      link.download = `coleta-suporte-ixc-${full.year}-${String(full.month).padStart(2, '0')}${subjectFileSuffix(full)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) { toast.error(error.message); }
  }

  async function handleDownloadMarkdown(reportId) {
    try {
      const full = analysis?.id === reportId ? analysis : await getSupportAnalysis(reportId);
      const content = buildSupportAnalysisMarkdown(full);
      const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `analise-suporte-${full.year}-${String(full.month).padStart(2, '0')}${subjectFileSuffix(full)}.md`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) { toast.error(error.message); }
  }

  function handleSelectSavedReport(report) {
    setYear(String(report.year));
    setMonth(String(report.month));
    setSelectedReportId(report.id);
    if (report.ai_connection_id) setSelectedConnectionId(report.ai_connection_id);
    if (report.requested_model || report.model) setModel(report.requested_model || report.model);
    if (report.reasoning_effort) setReasoningEffort(report.reasoning_effort);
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
      toast.success(['QUEUED', 'RUNNING'].includes(deleteTarget.status)
        ? 'Execução cancelada e análise excluída.' : 'Análise excluída.');
      setDeleteTarget(null);
    } catch (error) { toast.error(error.message); }
    finally { setDeleting(false); }
  }

  const status = analysis ? REPORT_STATUS[analysis.status] : null;
  const selectedYear = Number(year);
  const monthOptions = Array.from({ length: selectedYear === CURRENT_YEAR ? CURRENT_MONTH : 12 }, (_, index) => index + 1);
  const savedYears = reports.map((report) => report.year).filter((item) => Number.isInteger(item));
  const yearOptions = [...new Set([...savedYears, ...Array.from({ length: Math.max(1, CURRENT_YEAR - 2009) }, (_, index) => CURRENT_YEAR - index)])]
    .sort((left, right) => right - left);

  return (
    <Screen wide>
      <h1 style={{ margin: '0 0 12px', fontSize: 22, fontWeight: 650 }}>Análise mensal de suporte</h1>
      <Card>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 }}>
          <Field label="Ano" style={{ flex: '0.55 1 95px' }}>
            <Select value={year} disabled={scopeLocked} onChange={(event) => {
              const nextYear = Number(event.target.value);
              setYear(event.target.value);
              if (nextYear === CURRENT_YEAR && Number(month) > CURRENT_MONTH) setMonth(String(CURRENT_MONTH));
              setSelectedReportId(null);
            }}>
              {yearOptions.map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
          </Field>
          <Field label="Mês" style={{ flex: '1 1 145px' }}>
            <Select value={month} disabled={scopeLocked} onChange={(event) => { setMonth(event.target.value); setSelectedReportId(null); }}>
              {monthOptions.map((item) => <option key={item} value={item}>{new Date(2000, item - 1, 1).toLocaleDateString('pt-BR', { month: 'long' })}</option>)}
            </Select>
          </Field>
          <Field label="Escopo" style={{ flex: '0.9 1 155px' }}>
            <Select value={displayedScope} disabled={scopeLocked || !canRun} onChange={(event) => handleScopeChange(event.target.value)}>
              <option value="all">Todos os assuntos</option>
              <option value="subject">Um assunto</option>
            </Select>
          </Field>
          {displayedScope === 'subject' && <Field label="Assunto" style={{ flex: '1 1 175px' }}>
            <Select value={displayedSubjectKey} disabled={scopeLocked || subjectsLoading || !canRun} onChange={(event) => setSelectedSubjectKey(event.target.value)}>
              {subjectsLoading && <option value="">Carregando assuntos…</option>}
              {!subjectsLoading && !subjectOptions.length && <option value="">Nenhum assunto disponível</option>}
              {subjectMissing && <option value={displayedSubjectKey}>{formatSubjectName(analysis?.ixc_subject_name) || 'Assunto salvo'}</option>}
              {subjectOptions.map((item) => <option key={`${item.connection_id}:${item.id}`} value={JSON.stringify([item.connection_id, item.id])}>{formatSubjectName(item.name)}</option>)}
            </Select>
          </Field>}
          <Field label={<TipLabel tip="A conexão escolhida executa a análise de IA. Ela fica salva junto desta análise; o JSON original não depende desta opção e não será alterado.">Conexão de IA</TipLabel>} style={{ flex: '0.9 1 150px' }}>
            <Select
              value={displayedConnectionId || 'none'}
              disabled={!canRun || connectionsLoading || aiSettingsLocked || !aiConnections.length}
              onChange={(event) => setSelectedConnectionId(event.target.value)}
            >
              {aiConnections.length
                ? aiConnections.map((connection) => <option key={connection.id} value={connection.id}>{connection.name}</option>)
                : <option value="none">Nenhuma conexão ativa</option>}
            </Select>
          </Field>
          <Field label={<TipLabel tip="O modelo efetivamente usado fica salvo na análise. Na ausência de padrão, é priorizado um modelo mini, nano, haiku ou flash quando disponível.">Modelo</TipLabel>} style={{ flex: '0.9 1 150px' }}>
            {modelOptions.length ? <Select
              value={displayedModel || ''}
              disabled={!canRun || modelLoading || aiSettingsLocked || !selectedConnection}
              onChange={(event) => setModel(event.target.value)}
            >
              {modelOptions.map((option) => <option key={option.value} value={option.value}>{option.label || option.value}</option>)}
              {displayedModel && !modelOptions.some((option) => option.value === displayedModel)
                && <option value={displayedModel}>{displayedModel} · salvo</option>}
            </Select> : <Input
              value={displayedModel || ''}
              disabled={!canRun || aiSettingsLocked || !selectedConnection || modelLoading}
              onChange={(event) => setModel(event.target.value.trim())}
              placeholder={selectedConnection?.provider_key === 'codex-cli' ? 'default' : 'ID do modelo'}
            />}
          </Field>
          <Field label={<TipLabel tip="Baixo tende a usar menos tokens de raciocínio. Esforço maior pode consumir mais; modelo e cota da conta também afetam a duração.">Esforço</TipLabel>} style={{ flex: '0.75 1 125px' }}>
            <Select
              value={effortSelectValue}
              disabled={!canRun || aiSettingsLocked || !canSetEffort}
              onChange={(event) => setReasoningEffort(event.target.value)}
            >
              {effortOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </Select>
          </Field>
          <Button
            variant="primary"
            icon={resumableReportSelected ? 'refresh' : 'spark'}
            style={{ flex: '0 0 auto', alignSelf: 'flex-end' }}
            loading={resumableReportSelected ? continuing : starting}
            disabled={!canRun || !!runningReport || subjectsLoading || connectionsLoading || modelLoading
              || !displayedConnectionId || !requestedModel
              || (resumableReportSelected && analysis?.id !== activeReport?.id)
              || (displayedScope === 'subject' && !selectedSubject && !scopeLocked)}
            onClick={resumableReportSelected ? handleContinue : handleGenerate}
          >
            {failedReportSelected && collectionNeedsRestart ? 'Refazer coleta' : staleReportSelected ? 'Retomar análise' : failedReportSelected ? 'Continuar análise' : displayedScope === 'subject' ? 'Analisar assunto' : 'Gerar análise do mês'}
          </Button>
        </div>
        {!canRun && <div style={{ marginTop: 8, color: 'hsl(var(--muted-foreground))', fontSize: 12 }}>Seu perfil pode consultar as análises, mas não pode iniciar uma nova.</div>}
        {!connectionsLoading && !aiConnections.length && <div style={{ marginTop: 8, color: 'hsl(var(--muted-foreground))', fontSize: 12 }}>Ative uma conexão de IA em Integrações → Conexões para gerar a análise. A coleta JSON não será modificada.</div>}
      </Card>

      {analysis?.status === 'FAILED' && <Card>
        <div style={{ display: 'flex', gap: '4px 10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <strong>Análise de {monthLabel(analysis.month, analysis.year)} · {analysis.ixc_subject_id ? formatSubjectName(analysis.ixc_subject_name) || 'Assunto selecionado' : 'Todos os assuntos'}</strong>
          <span style={{ color: 'hsl(var(--muted-foreground))', fontSize: 12.5 }}>{analysis.progress_detail || 'A análise foi interrompida.'}</span>
          <span style={{ marginLeft: 'auto' }}><Badge tone={status?.tone || 'neutral'}>{status?.label || analysis.status}</Badge></span>
        </div>
        <Banner tone="danger" title="A análise não foi concluída" style={{ marginTop: 10 }}>
          {analysis.error_message || 'Confira as conexões IXC/IA e a fila do worker. A coleta e os lotes concluídos podem ser continuados acima.'}
        </Banner>
      </Card>}

      {staleReportSelected && analysis?.id === activeReport?.id && <Card>
        <div role="status" style={{ color: 'hsl(var(--destructive))', fontSize: 13 }}>
          Esta execução está sem atualização há pelo menos 10 minutos. “Retomar análise” continua com a coleta já salva; se o checkpoint for incompatível, a API reinicia a coleta nessa análise.
        </div>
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
          onDownloadMarkdown={handleDownloadMarkdown}
          onDownloadJson={handleDownload}
        />}

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleDeleteSavedReport}
        loading={deleting}
        danger
        title={['QUEUED', 'RUNNING'].includes(deleteTarget?.status) ? 'Cancelar e excluir análise?' : 'Excluir análise salva?'}
        message={['QUEUED', 'RUNNING'].includes(deleteTarget?.status)
          ? 'A execução será interrompida no próximo checkpoint e a análise, junto com os dados parciais coletados, será apagada permanentemente. Esta ação não pode ser desfeita.'
          : 'A análise e a coleta salva serão apagadas permanentemente do sistema. Esta ação não pode ser desfeita.'}
        confirmLabel={['QUEUED', 'RUNNING'].includes(deleteTarget?.status) ? 'Cancelar e excluir' : 'Excluir análise'}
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
