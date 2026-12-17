import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Banner, Button, Card, ConfirmDialog, Field, Input, Screen, Select, Spinner, useToast } from '@/components/ds';
import { usePermissions } from '../../hooks/usePermissions';
import { continueSupportAnalysis, generateSupportAnalysis, getSupportAnalysis, listSupportAnalyses, listSupportAnalysisSubjects, reanalyzeSupportAnalysis } from '../../services/isp';
import { discoverConnection, getCodexModels, listConnections } from '../../services/integrations';
import SupportAnalysisDetails from './SupportAnalysisDetails';
import { formatInteger, monthLabel, REPORT_STATUS } from './support-analysis.constants';
import { buildSupportAnalysisJsonPayload, buildSupportAnalysisMarkdown } from './support-analysis.export';

const CURRENT_MONTH = Math.max(1, Math.min(12, new Date().getMonth() + 1));

export default function AnaliseSuporte() {
  const toast = useToast();
  const { can } = usePermissions();
  const [reports, setReports] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [month, setMonth] = useState(String(CURRENT_MONTH));
  const [lookback, setLookback] = useState('90');
  const [includeFinancialData, setIncludeFinancialData] = useState(true);
  const [scanScope, setScanScope] = useState('all');
  const [subjectOptions, setSubjectOptions] = useState([]);
  const [subjectCatalogLoaded, setSubjectCatalogLoaded] = useState(false);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [selectedSubjectKey, setSelectedSubjectKey] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [reanalyzeConfirmOpen, setReanalyzeConfirmOpen] = useState(false);
  const [reanalyzeSettingsMode, setReanalyzeSettingsMode] = useState(false);
  const [aiConnections, setAiConnections] = useState([]);
  const [connectionsLoading, setConnectionsLoading] = useState(true);
  const [selectedConnectionId, setSelectedConnectionId] = useState('');
  const [modelOptions, setModelOptions] = useState([]);
  const [modelLoading, setModelLoading] = useState(false);
  const [model, setModel] = useState('');
  const [customModel, setCustomModel] = useState('');
  const [reasoningEffort, setReasoningEffort] = useState('low');
  const canRun = can('isp.support-analysis.run');
  const canReadFinancial = can('isp.support-analysis.finance');
  const monthReports = useMemo(() => reports.filter((report) => report.year === 2026 && report.month === Number(month)), [reports, month]);
  const latestForMonth = monthReports[0] ?? null;
  const runningReport = monthReports.find((report) => ['QUEUED', 'RUNNING'].includes(report.status));
  const activeReport = runningReport ?? monthReports.find((report) => report.id === selectedReportId) ?? latestForMonth;
  const failedReportSelected = activeReport?.status === 'FAILED';
  const reportSettings = analysis?.id === activeReport?.id ? analysis : activeReport;
  const savedSettingsLocked = failedReportSelected && !reanalyzeSettingsMode;
  const canContinueSaved = Boolean(aiConnections.some((connection) => connection.id === reportSettings?.ai_connection_id)
    && (reportSettings?.requested_model || reportSettings?.model));
  const displayedConnectionId = savedSettingsLocked ? reportSettings?.ai_connection_id || selectedConnectionId : selectedConnectionId;
  const displayedModel = savedSettingsLocked ? reportSettings?.requested_model || reportSettings?.model || model || 'default' : model;
  const displayedEffort = savedSettingsLocked ? reportSettings?.reasoning_effort || reasoningEffort : reasoningEffort;
  const selectedConnection = aiConnections.find((connection) => connection.id === displayedConnectionId);
  const canSetEffort = selectedConnection?.provider_key === 'codex-cli'
    || (selectedConnection?.provider_key === 'openai' && /^(gpt-[56]|o\d)/i.test(displayedModel));
  const canSetExtraHigh = selectedConnection?.provider_key === 'codex-cli'
    || (selectedConnection?.provider_key === 'openai'
      && (/^gpt-6(?:[.-]|$)/i.test(displayedModel) || /^gpt-5\.(?:[4-9]|[1-9]\d)(?:[.-]|$)/i.test(displayedModel)));
  const effectiveEffort = !savedSettingsLocked && reasoningEffort === 'xhigh' && !canSetExtraHigh
    ? 'high' : savedSettingsLocked ? displayedEffort : reasoningEffort;
  const displayedEffortValue = savedSettingsLocked && !reportSettings?.reasoning_effort
    ? 'default' : canSetEffort ? effectiveEffort : 'unavailable';
  const requestedModel = savedSettingsLocked ? displayedModel : model === '__custom__' ? customModel.trim() : model;
  const scopeLocked = failedReportSelected;
  const reportSubjectKey = reportSettings?.ixc_connection_id && reportSettings?.ixc_subject_id
    ? JSON.stringify([reportSettings.ixc_connection_id, reportSettings.ixc_subject_id]) : '';
  const displayedScanScope = scopeLocked ? reportSubjectKey ? 'subject' : 'all' : scanScope;
  const displayedSubjectKey = scopeLocked ? reportSubjectKey : selectedSubjectKey;
  const selectedSubject = subjectOptions.find((item) => JSON.stringify([item.connection_id, item.id]) === selectedSubjectKey);

  const loadList = useCallback(async () => {
    const data = await listSupportAnalyses();
    setReports(data);
    return data;
  }, []);

  const loadDetail = useCallback(async (id) => {
    if (!id) { setAnalysis(null); return; }
    const result = await getSupportAnalysis(id);
    setAnalysis(result);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const data = await loadList();
        const current = data.find((item) => item.year === 2026 && item.month === CURRENT_MONTH);
        if (mounted && current) {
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
        const available = items.filter((connection) =>
          connection.status === 'ACTIVE'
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
    const connection = aiConnections.find((item) => item.id === selectedConnectionId);
    if (!connection) {
      setModelOptions([]);
      setModel('');
      return undefined;
    }
    let mounted = true;
    setModelLoading(true);
    setModelOptions([]);
    setCustomModel('');
    const config = connection.config && typeof connection.config === 'object' ? connection.config : {};
    const configuredModel = typeof config.default_model === 'string' && config.default_model ? config.default_model
      : typeof config.model === 'string' && config.model ? config.model
        : connection.provider_key === 'codex-cli' ? 'default'
          : connection.provider_key === 'openai' ? 'gpt-4o-mini'
            : connection.provider_key === 'anthropic' ? 'claude-3-5-haiku' : '';
    setReasoningEffort(['low', 'medium', 'high', 'xhigh'].includes(config.default_reasoning_effort)
      ? config.default_reasoning_effort : 'low');
    if (!['codex-cli', 'openai', 'anthropic'].includes(connection.provider_key)) {
      setModel(configuredModel);
      setModelLoading(false);
      return undefined;
    }
    const loadModels = connection.provider_key === 'codex-cli'
      ? getCodexModels(connection.id).then((result) => result?.models || [])
      : discoverConnection(connection.id).then((resources) => (resources || [])
        .filter((resource) => resource.kind === 'model' && !/(embedding|whisper|transcri|moderation|dall-e|tts)/i.test(resource.id))
        .map((resource) => ({ value: resource.id, label: resource.name || resource.id })));
    loadModels
      .then((availableModels) => {
        if (!mounted) return;
        const discoveredOptions = Array.isArray(availableModels) && availableModels.length
          ? availableModels : connection.provider_key === 'codex-cli' ? [{ value: 'default', label: 'Padrão da conta ChatGPT' }] : [];
        const options = configuredModel && !discoveredOptions.some((option) => option.value === configuredModel)
          ? [...discoveredOptions, { value: configuredModel, label: `${configuredModel} · configurado na conexão` }]
          : discoveredOptions;
        setModelOptions(options);
        const economical = options.find((option) => /mini|nano|haiku|flash/i.test(`${option.value} ${option.label}`));
        setModel(options.some((option) => option.value === configuredModel)
          ? configuredModel : economical?.value || options[0]?.value || configuredModel);
      })
      .catch((error) => {
        if (!mounted) return;
        setModelOptions([]);
        setModel(configuredModel);
        toast.error(error.message);
      })
      .finally(() => { if (mounted) setModelLoading(false); });
    return () => { mounted = false; };
  }, [aiConnections, selectedConnectionId, toast]);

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
        if (latest.status === 'COMPLETED' || latest.status === 'FAILED') await loadList();
      } catch (error) { toast.error(error.message); }
    }, 4000);
    return () => clearInterval(timer);
  }, [analysis?.id, analysis?.status, loadList, toast]);

  async function handleGenerate() {
    setStarting(true);
    try {
      const result = await generateSupportAnalysis({
        month: Number(month), lookback_days: Number(lookback),
        connection_id: selectedConnectionId, model: requestedModel, reasoning_effort: canSetEffort ? effectiveEffort : undefined,
        ...(scanScope === 'subject' && selectedSubject
          ? { ixc_connection_id: selectedSubject.connection_id, ixc_subject_id: selectedSubject.id }
          : {}),
        include_financial_data: canReadFinancial && includeFinancialData,
      });
      setSelectedReportId(result.id);
      setAnalysis(result);
      await loadList();
      toast.success(scanScope === 'subject'
        ? `Análise do assunto ${selectedSubject?.name || ''} iniciada para ${monthLabel(month)}.`
        : `Varredura de ${monthLabel(month)} iniciada.`);
    } catch (error) { toast.error(error.message); }
    finally { setStarting(false); }
  }

  async function handleScanScopeChange(value) {
    setScanScope(value);
    if (value !== 'subject' || subjectCatalogLoaded || subjectsLoading) return;
    setSubjectsLoading(true);
    try {
      const subjects = await listSupportAnalysisSubjects();
      setSubjectOptions(subjects);
      setSubjectCatalogLoaded(true);
      if (subjects.length) setSelectedSubjectKey(JSON.stringify([subjects[0].connection_id, subjects[0].id]));
      else toast.info('Nenhum assunto foi encontrado nas conexões IXC ativas.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSubjectsLoading(false);
    }
  }

  async function handleContinue() {
    if (!analysis || analysis.status !== 'FAILED') return;
    setContinuing(true);
    try {
      const result = await continueSupportAnalysis(analysis.id);
      setSelectedReportId(result.id);
      setAnalysis(result);
      await loadList();
      toast.success('Continuação iniciada.');
    } catch (error) { toast.error(error.message); }
    finally { setContinuing(false); }
  }

  function beginReanalyzeSettings() {
    const savedConnectionId = reportSettings?.ai_connection_id;
    const nextConnectionId = aiConnections.some((connection) => connection.id === savedConnectionId)
      ? savedConnectionId : aiConnections[0]?.id || '';
    setSelectedConnectionId(nextConnectionId);
    const target = aiConnections.find((connection) => connection.id === nextConnectionId);
    const targetConfig = target?.config && typeof target.config === 'object' ? target.config : {};
    const savedModel = reportSettings?.requested_model || reportSettings?.model || targetConfig.default_model;
    if (savedModel) setModel(savedModel);
    else if (model === '__custom__') {
      setModel(typeof targetConfig.default_model === 'string' ? targetConfig.default_model
        : typeof targetConfig.model === 'string' ? targetConfig.model
          : target?.provider_key === 'codex-cli' ? 'default'
            : target?.provider_key === 'anthropic' ? 'claude-3-5-haiku' : 'gpt-4o-mini');
    }
    setCustomModel('');
    setReasoningEffort(reportSettings?.reasoning_effort || targetConfig.default_reasoning_effort || 'low');
    setReanalyzeSettingsMode(true);
  }

  async function handleReanalyze() {
    if (!analysis || analysis.status !== 'FAILED') return;
    setReanalyzing(true);
    try {
      const result = await reanalyzeSupportAnalysis(analysis.id, {
        connection_id: selectedConnectionId,
        model: requestedModel,
        reasoning_effort: canSetEffort ? effectiveEffort : undefined,
      });
      setReanalyzeConfirmOpen(false);
      setReanalyzeSettingsMode(false);
      setSelectedReportId(result.id);
      setAnalysis(result);
      await loadList();
      toast.success(result.evidence?.orders?.length
        ? 'Reanálise iniciada usando a coleta IXC já salva.'
        : 'Reanálise iniciada; a coleta IXC será consultada novamente.');
    } catch (error) { toast.error(error.message); }
    finally { setReanalyzing(false); }
  }

  async function handleDownload() {
    if (!analysis) return;
    try {
      const full = await getSupportAnalysis(analysis.id);
      const payload = JSON.stringify(buildSupportAnalysisJsonPayload(full), null, 2);
      const url = URL.createObjectURL(new Blob([payload], { type: 'application/json;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `analise-suporte-2026-${String(full.month).padStart(2, '0')}${subjectFileSuffix(full)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) { toast.error(error.message); }
  }

  function handleDownloadPresentationReport() {
    if (!analysis) return;
    const markdown = buildSupportAnalysisMarkdown(analysis);
    downloadTextFile(markdown, `relatorio-suporte-2026-${String(analysis.month).padStart(2, '0')}${subjectFileSuffix(analysis)}.md`, 'text/markdown;charset=utf-8');
  }

  const status = analysis ? REPORT_STATUS[analysis.status] : null;
  const monthOptions = Array.from({ length: CURRENT_MONTH }, (_, index) => index + 1);
  const scanSubjectName = scopeLocked ? reportSettings?.ixc_subject_name : selectedSubject?.name;
  const scanSubjectOptionMissing = displayedScanScope === 'subject' && displayedSubjectKey
    && !subjectOptions.some((item) => JSON.stringify([item.connection_id, item.id]) === displayedSubjectKey);
  const canStartSelectedScope = scanScope !== 'subject' || Boolean(selectedSubject);

  return (
    <Screen wide>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 14 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 650 }}>Análise mensal de suporte</h1>
        {analysis?.status === 'COMPLETED' && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Button icon="file-text" variant="primary" onClick={handleDownloadPresentationReport}>Baixar relatório para apresentação (.md)</Button>
          <Button icon="download" title="O arquivo contém mensagens sanitizadas para análise externa. Revise antes de compartilhar." onClick={handleDownload}>Baixar dados completos para IA (JSON)</Button>
        </div>}
      </div>

      <Card>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', alignItems: 'end', gap: 10 }}>
          <Field label={<TipLabel tip={Number(month) === CURRENT_MONTH && new Date().getDate() < new Date(new Date().getFullYear(), CURRENT_MONTH, 0).getDate() ? 'O mês ainda está aberto; a análise considera os dados disponíveis até agora.' : 'Escolha o mês de O.S. finalizadas que será analisado.'}>Mês de 2026</TipLabel>}>
            <Select value={month} onChange={(event) => { setMonth(event.target.value); setSelectedReportId(null); setReanalyzeSettingsMode(false); setReanalyzeConfirmOpen(false); }}>{monthOptions.map((item) => <option key={item} value={item}>{monthLabel(item)}</option>)}</Select>
          </Field>
          <Field label={<TipLabel tip="A janela inclui O.S. anteriores ao mês para identificar reincidências. A coleta começa em 1º de janeiro de 2026.">Janela</TipLabel>}>
            <Select value={lookback} disabled={scopeLocked} onChange={(event) => setLookback(event.target.value)}><option value="30">30 dias</option><option value="60">60 dias</option><option value="90">90 dias</option><option value="120">120 dias</option><option value="180">180 dias</option></Select>
          </Field>
          <Field label={<TipLabel tip="Todos os assuntos gera o mês completo. Um assunto cria um relatório menor, que pode terminar mais rápido; repita para os demais assuntos.">Escopo</TipLabel>}>
            <Select value={displayedScanScope} disabled={scopeLocked || !canRun} onChange={(event) => handleScanScopeChange(event.target.value)}><option value="all">Todos os assuntos</option><option value="subject">Um assunto</option></Select>
          </Field>
          {displayedScanScope === 'subject' && <Field label={<TipLabel tip="O relatório fica restrito a este assunto e à conexão indicada; as demais categorias não entram nesta versão.">Assunto</TipLabel>}>
            <Select value={displayedSubjectKey} disabled={scopeLocked || subjectsLoading || !canRun} onChange={(event) => setSelectedSubjectKey(event.target.value)}>
              {subjectsLoading && <option value="">Carregando assuntos…</option>}
              {!subjectsLoading && !subjectOptions.length && <option value="">Nenhum assunto disponível</option>}
              {scanSubjectOptionMissing && <option value={displayedSubjectKey}>{scanSubjectName || reportSettings?.ixc_subject_id}</option>}
              {subjectOptions.map((item) => <option key={`${item.connection_id}:${item.id}`} value={JSON.stringify([item.connection_id, item.id])}>{item.name} · #{item.id} · {item.connection_name}</option>)}
            </Select>
          </Field>}
          <Field label={<TipLabel tip="A conexão escolhida é gravada neste relatório e usada em todas as chamadas de IA.">Conexão de IA</TipLabel>}>
            <Select value={displayedConnectionId || 'none'} disabled={!canRun || connectionsLoading || savedSettingsLocked || !aiConnections.length} onChange={(event) => setSelectedConnectionId(event.target.value)}>
              {aiConnections.length ? aiConnections.map((connection) => <option key={connection.id} value={connection.id}>{connection.name} · {connection.provider_key}</option>) : <option value="none">Nenhuma conexão ativa</option>}
            </Select>
          </Field>
          <Field label={<TipLabel tip={selectedConnection?.provider_key === 'codex-cli' && displayedModel === 'default' ? 'A conta escolhe o modelo padrão. Selecione um modelo explícito para controlar o modelo desta análise.' : 'O identificador do modelo usado fica salvo no relatório.'}>Modelo</TipLabel>}>
            {modelOptions.length ? <>
              <Select value={displayedModel} disabled={!canRun || modelLoading || savedSettingsLocked} onChange={(event) => setModel(event.target.value)}>
                {modelOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                {(savedSettingsLocked || selectedConnectionId === reportSettings?.ai_connection_id) && displayedModel && displayedModel !== '__custom__' && !modelOptions.some((option) => option.value === displayedModel) && <option value={displayedModel}>{displayedModel} · salvo</option>}
                {selectedConnection?.provider_key === 'codex-cli' && <option value="__custom__">Informar outro modelo…</option>}
              </Select>
              {selectedConnection?.provider_key === 'codex-cli' && model === '__custom__' && !savedSettingsLocked && <Input value={customModel} disabled={!canRun} onChange={(event) => setCustomModel(event.target.value.trim())} placeholder="ID do modelo Codex" />}
            </> : <Input value={displayedModel === 'default' ? '' : displayedModel} disabled={!canRun || savedSettingsLocked || !selectedConnection} onChange={(event) => setModel(event.target.value.trim())} placeholder="Ex.: gpt-4o-mini" />}
          </Field>
          <Field label={<TipLabel tip={canSetEffort ? 'Baixo tende a usar menos tokens de raciocínio; esforço maior pode consumir mais. A cota depende do modelo e do plano.' : 'Disponível para Codex CLI e modelos de raciocínio OpenAI compatíveis.'}>Esforço</TipLabel>}>
            <Select value={displayedEffortValue} disabled={!canRun || savedSettingsLocked || !canSetEffort} onChange={(event) => setReasoningEffort(event.target.value)}>
              <option value="default" disabled>Padrão da tentativa antiga</option><option value="unavailable" disabled>Não disponível para este modelo</option>
              <option value="low">Baixo</option><option value="medium">Médio</option><option value="high">Alto</option>{(canSetExtraHigh || (savedSettingsLocked && displayedEffort === 'xhigh')) && <option value="xhigh" disabled={savedSettingsLocked}>Extra alto{savedSettingsLocked ? ' · salvo' : ''}</option>}
            </Select>
          </Field>
          {canReadFinancial && <Field label={<TipLabel tip="Consulta títulos dos clientes com O.S. de cancelamento. O snapshot financeiro e os valores podem ser enviados à conexão de IA escolhida e ficam visíveis apenas a perfis autorizados.">Financeiro</TipLabel>}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 40, fontSize: 13 }}>
              <input type="checkbox" checked={includeFinancialData} disabled={!canRun || savedSettingsLocked} onChange={(event) => setIncludeFinancialData(event.target.checked)} />
              Incluir dados de contas a receber
            </label>
          </Field>}
          <Button variant="primary" icon={failedReportSelected ? 'refresh' : 'spark'} loading={failedReportSelected ? continuing : starting} disabled={!canRun || !!runningReport || connectionsLoading || modelLoading || !displayedConnectionId || !requestedModel || (!failedReportSelected && !canStartSelectedScope) || (failedReportSelected && (analysis?.id !== activeReport.id || reanalyzeSettingsMode || !canContinueSaved))} onClick={failedReportSelected ? handleContinue : handleGenerate}>
            {failedReportSelected ? canContinueSaved ? 'Continuar análise salva' : 'Reanálise necessária' : scanScope === 'subject' ? 'Analisar assunto' : 'Gerar análise do mês'}
          </Button>
          {failedReportSelected && !canContinueSaved && <HelpTip text="Esta tentativa antiga não salvou conexão e modelo. Use ‘Usar outra conexão ou modelo’ para reanalisar com opções explícitas." />}
        </div>
        {!canRun && <div style={{ display: 'flex', justifyContent: 'flex-end' }}><HelpTip text="Seu perfil pode consultar relatórios, mas não tem permissão para iniciar uma análise." /></div>}
      </Card>

      {analysis && <Card>
        <div style={{ display: 'flex', gap: '4px 10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <strong>Relatório de {monthLabel(analysis.month)}{analysis.ixc_subject_id ? ` · ${analysis.ixc_subject_name || 'Assunto'} (#${analysis.ixc_subject_id})` : ''}</strong>
          {analysis.status !== 'COMPLETED' && <span style={{ color: 'hsl(var(--muted-foreground))', fontSize: 12.5 }}>{analysis.progress_detail || 'Aguardando início.'}</span>}
          {analysis.status === 'COMPLETED' && <span style={{ color: 'hsl(var(--muted-foreground))', fontSize: 12 }}>Fontes: {formatInteger(analysis.source_connection_count)} conexões · {formatInteger(analysis.source_subject_count)} assuntos · {formatInteger(analysis.source_order_count)} O.S. na janela · modelo {analysis.model || 'sem chamada de IA'}</span>}
          <Badge tone={status?.tone || 'neutral'} style={{ marginLeft: 'auto' }}>{status?.label || analysis.status}</Badge>
        </div>
        {['QUEUED', 'RUNNING'].includes(analysis.status) && <div style={{ marginTop: 12, height: 7, borderRadius: 99, background: 'hsl(var(--muted))', overflow: 'hidden' }}><div style={{ width: analysis.progress_total ? `${Math.min(100, Math.round((analysis.progress_current / analysis.progress_total) * 100))}%` : '8%', height: '100%', background: 'hsl(var(--primary))', transition: 'width 250ms ease' }} /></div>}
        {analysis.status === 'FAILED' && <Banner tone="danger" title="A análise não foi concluída" style={{ marginTop: 12 }}>{analysis.error_message || 'Verifique a conexão IXC, o worker e a conexão de IA antes de tentar novamente.'}</Banner>}
        {analysis.status === 'FAILED' && canRun && <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>{aiConnections.find((connection) => connection.id === analysis.ai_connection_id)?.name || (analysis.model ? 'Conexão registrada' : 'Conexão não registrada')} · {analysis.requested_model || analysis.model || 'modelo padrão'} · esforço {analysis.reasoning_effort || 'padrão'}</span>
          <HelpTip text={analysis.evidence && Array.isArray(analysis.evidence.orders) && analysis.evidence.orders.every((order) => typeof order.mensagem_sanitizada === 'string' && typeof order.resposta_sanitizada === 'string') ? 'Continuar preserva a coleta e os lotes de IA já concluídos.' : 'A continuação aproveita os lotes salvos; se a coleta não terminou, consulta o IXC novamente.'} />
          {!reanalyzeSettingsMode
            ? <Button disabled={connectionsLoading || !aiConnections.length || !!runningReport || reanalyzing || continuing} onClick={beginReanalyzeSettings}>Usar outra conexão ou modelo</Button>
            : <>
              <Button variant="primary" icon="refresh" title="Refaz os lotes da IA e consome nova cota. A coleta IXC já salva será reaproveitada." loading={reanalyzing} disabled={!selectedConnectionId || !requestedModel || connectionsLoading || modelLoading || !!runningReport} onClick={() => setReanalyzeConfirmOpen(true)}>Reanalisar com estas opções</Button>
              <Button disabled={reanalyzing} onClick={() => setReanalyzeSettingsMode(false)}>{canContinueSaved ? 'Voltar à continuação salva' : 'Fechar seleção'}</Button>
            </>}
        </div>}
      </Card>}

      {analysis && (analysis.status === 'COMPLETED' || monthReports.length > 1) && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'end' }}>
        {analysis.status === 'COMPLETED' && <Field label={<TipLabel tip="Filtra os registros exibidos no relatório por cliente, assunto, data ou número de O.S.">Filtrar evidências</TipLabel>} style={{ flex: '1 1 280px' }}><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cliente, assunto, data ou O.S.…" /></Field>}
        {monthReports.length > 1 && <Field label={<TipLabel tip="Cada versão pode cobrir todos os assuntos ou um assunto selecionado.">Versão</TipLabel>} style={{ minWidth: 230 }}><Select value={activeReport?.id} onChange={(event) => setSelectedReportId(event.target.value)}>{monthReports.map((item) => <option key={item.id} value={item.id}>{new Date(item.created_at).toLocaleString('pt-BR')} · {item.ixc_subject_id ? item.ixc_subject_name || `Assunto #${item.ixc_subject_id}` : 'Todos os assuntos'} · {REPORT_STATUS[item.status]?.label || item.status}</option>)}</Select></Field>}
      </div>}

      {loading ? <div style={{ display: 'grid', placeItems: 'center', padding: 42 }}><Spinner size="lg" /></div> : analysis?.status === 'COMPLETED' ? <SupportAnalysisDetails analysis={analysis} query={query} /> : !analysis ? <Card><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><span style={{ color: 'hsl(var(--muted-foreground))', fontSize: 13 }}>Nenhum relatório de {monthLabel(month)}.</span>{canRun && <Button variant="primary" onClick={handleGenerate} loading={starting}>Gerar análise</Button>}</div></Card> : null}

      <ConfirmDialog
        open={reanalyzeConfirmOpen}
        onClose={() => !reanalyzing && setReanalyzeConfirmOpen(false)}
        onConfirm={handleReanalyze}
        loading={reanalyzing}
        title="Reanalisar com outra configuração?"
        message={analysis?.evidence && Array.isArray(analysis.evidence.orders) && analysis.evidence.orders.every((order) => typeof order.mensagem_sanitizada === 'string' && typeof order.resposta_sanitizada === 'string')
          ? 'A coleta IXC salva será mantida, mas as respostas parciais da IA serão apagadas e refeitas com a conexão, modelo e esforço selecionados. Isso fará novas chamadas e consumirá a cota da conta.'
          : 'As respostas parciais da IA serão apagadas e a coleta será refeita antes da análise com a conexão, modelo e esforço selecionados. Isso fará novas chamadas e consumirá a cota da conta.'}
        confirmLabel="Reanalisar agora"
      />
    </Screen>
  );
}

function downloadTextFile(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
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

function HelpTip({ text }) {
  return <span role="img" aria-label={text} title={text} tabIndex={0} style={{ cursor: 'help', fontSize: 13, opacity: 0.75 }}>ⓘ</span>;
}
