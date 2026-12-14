import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ReactFlow, ReactFlowProvider, Background, Controls, MiniMap,
  addEdge, applyNodeChanges, applyEdgeChanges, useReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Screen, PageHeader, Badge, Button, IconButton, SegmentedControl, Modal, ConfirmDialog, Field, Input, useToast, Spinner } from '@/components/ds';
import {
  getWorkflow, getNodesCatalog, saveWorkflowVersion, listWorkflowVersions,
  exportWorkflow, publishWorkflow, unpublishWorkflow,
} from '../../services/automation';
import { usePermissions } from '../../hooks/usePermissions';
import { NODE_CATEGORY_ORDER } from './automation.constants';
import { NODE_TYPES } from './canvas/StudioNode';
import CollapsedRail from './canvas/CollapsedRail';
import { graphToFlow, flowToGraph, normalizeTrigger, groupByCategory } from './canvas/flow-graph';
import WorkflowStatusBadge from './WorkflowStatusBadge';
import TriggerEditor from './editor/TriggerEditor';
import VersionsModal from './editor/VersionsModal';
import ExecuteDrawer from './editor/ExecuteDrawer';
import { NodeFields, useNodeFieldRefs } from './editor/NodeFields';

// Canvas do editor de fluxos. Compartilha o mesmo grafo com a vista em lista;
// mantém o painel de propriedades fixo ao lado do desenho e reutiliza NodeFields.
// A configuração de nó, a conversão do grafo e o trilho recolhido ficam em
// módulos próprios; este arquivo coordena o estado e as ações da tela.

// ─── Canvas interno (dentro do ReactFlowProvider) ────────────
function FluxoCanvasInner() {
  const toast = useToast();
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { screenToFlowPosition } = useReactFlow();

  const [workflow, setWorkflow] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [rfNodes, setRfNodes] = useState([]);
  const [rfEdges, setRfEdges] = useState([]);
  const [trigger, setTrigger] = useState({ type: 'manual' });
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);

  const [selId, setSelId] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [openCat, setOpenCat] = useState(NODE_CATEGORY_ORDER[0]);
  const [jsonDrafts, setJsonDrafts] = useState({}); // { [nodeId]: { [fieldKey]: text } }
  const [removing, setRemoving] = useState(false);

  const [triggerOpen, setTriggerOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveNote, setSaveNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState([]);
  const [powerConfirm, setPowerConfirm] = useState(null); // 'on' | 'off'
  const [publishing, setPublishing] = useState(false);
  const [executeOpen, setExecuteOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const flowWrapRef = useRef(null);

  const defsByType = useMemo(() => Object.fromEntries(catalog.map((d) => [d.type, d])), [catalog]);
  const canWrite = can('automation.workflows.write');

  // As listas de referência (conexões/templates/assistentes) atendem QUALQUER
  // passo que o usuário venha a selecionar, então a união dos campos do catálogo
  // é o que decide o que carregar — não o passo selecionado no momento.
  const allFields = useMemo(() => catalog.flatMap((d) => d.fields || []), [catalog]);
  const { refs } = useNodeFieldRefs(allFields, { enabled: canWrite });

  async function load() {
    setLoading(true);
    try {
      const [detail, nodes] = await Promise.all([getWorkflow(id), getNodesCatalog()]);
      const dbt = Object.fromEntries((nodes.items || []).map((d) => [d.type, d]));
      const { rfNodes: rn, rfEdges: re } = graphToFlow(detail.current_graph, dbt);
      setWorkflow(detail);
      setCatalog(nodes.items || []);
      setRfNodes(rn);
      setRfEdges(re);
      setTrigger(normalizeTrigger(detail.current_trigger));
      setVersions(detail.versions || []);
      setJsonDrafts({});
      setSelId(null);
      setDirty(false);
    } catch (err) {
      toast.error(err.message);
      navigate('/automacao/fluxos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const onNodesChange = useCallback((changes) => {
    setRfNodes((nds) => applyNodeChanges(changes, nds));
    if (changes.some((c) => c.type === 'position' && c.dragging === false)) setDirty(true);
  }, []);

  const onEdgesChange = useCallback((changes) => {
    setRfEdges((eds) => applyEdgeChanges(changes, eds));
    if (changes.some((c) => c.type === 'remove')) setDirty(true);
  }, []);

  const onConnect = useCallback((connection) => {
    if (!canWrite) return;
    setRfEdges((eds) => addEdge({ ...connection, sourceHandle: connection.sourceHandle ?? 'success', type: 'default' }, eds));
    setDirty(true);
  }, [canWrite]);

  function addNode(definition) {
    const base = definition.type.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const ids = new Set(rfNodes.map((n) => n.id));
    let seq = rfNodes.length + 1;
    let newId = `${base}_${seq}`;
    while (ids.has(newId)) { seq += 1; newId = `${base}_${seq}`; }
    // Nasce no CENTRO do canvas visível (respeita zoom/pan atuais).
    const rect = flowWrapRef.current?.getBoundingClientRect();
    const position = (screenToFlowPosition && rect)
      ? screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
      : { x: 120 + rfNodes.length * 30, y: 80 + rfNodes.length * 20 };
    setRfNodes((nds) => [...nds, {
      id: newId,
      type: 'studioNode',
      position,
      data: { name: definition.label, nodeType: definition.type, config: {}, definition },
    }]);
    setSelId(newId);
    setDirty(true);
    if (!inspectorOpen) setInspectorOpen(true);
  }

  function removeSelected() {
    if (!selId) return;
    setRfNodes((nds) => nds.filter((n) => n.id !== selId));
    setRfEdges((eds) => eds.filter((e) => e.source !== selId && e.target !== selId));
    setJsonDrafts((d) => { const next = { ...d }; delete next[selId]; return next; });
    setSelId(null);
    setRemoving(false);
    setDirty(true);
  }

  const selected = rfNodes.find((n) => n.id === selId) || null;
  const selectedDef = selected ? defsByType[selected.data.nodeType] : null;

  function setNodeName(name) {
    setRfNodes((nds) => nds.map((n) => (n.id === selId ? { ...n, data: { ...n.data, name } } : n)));
    setDirty(true);
  }

  function setField(key, value) {
    setRfNodes((nds) => nds.map((n) => {
      if (n.id !== selId) return n;
      const next = { ...(n.data.config || {}) };
      if (value === '' || value === undefined || value === null) delete next[key]; else next[key] = value;
      return { ...n, data: { ...n.data, config: next } };
    }));
    setDirty(true);
  }

  function setJsonDraft(key, text) {
    setJsonDrafts((d) => ({ ...d, [selId]: { ...(d[selId] || {}), [key]: text } }));
    setDirty(true);
  }

  // Rascunhos JSON do nó selecionado, com o valor salvo como ponto de partida.
  const selectedJsonDrafts = useMemo(() => {
    if (!selected || !selectedDef) return {};
    const draftForNode = jsonDrafts[selId] || {};
    const out = {};
    for (const f of (selectedDef.fields || []).filter((x) => x.type === 'json')) {
      if (typeof draftForNode[f.key] === 'string') { out[f.key] = draftForNode[f.key]; continue; }
      const v = selected.data.config?.[f.key];
      out[f.key] = v === undefined || v === null ? '' : JSON.stringify(v, null, 2);
    }
    return out;
  }, [selected, selectedDef, jsonDrafts, selId]);

  // Monta o grafo aplicando os rascunhos JSON (com validação). Null = inválido.
  function buildGraph() {
    const nodes = [];
    for (const n of rfNodes) {
      const def = defsByType[n.data.nodeType];
      const config = { ...(n.data.config || {}) };
      const draftForNode = jsonDrafts[n.id] || {};
      for (const f of (def?.fields || []).filter((x) => x.type === 'json')) {
        if (!(f.key in draftForNode)) continue;
        const raw = String(draftForNode[f.key] ?? '').trim();
        if (!raw) { delete config[f.key]; continue; }
        try { config[f.key] = JSON.parse(raw); } catch {
          toast.error(`No passo "${n.data.name}", o campo "${f.label}" não está num JSON válido.`);
          return null;
        }
      }
      nodes.push({ id: n.id, type: n.data.nodeType, name: n.data.name, config });
    }
    const rfWithConfig = nodes.map((n) => {
      const orig = rfNodes.find((x) => x.id === n.id);
      return { id: n.id, position: orig.position, data: { nodeType: n.type, name: n.name, config: n.config } };
    });
    return flowToGraph(rfWithConfig, rfEdges);
  }

  async function handleSaveVersion() {
    if (!rfNodes.length) { toast.error('O fluxo precisa de pelo menos um passo.'); return; }
    const graph = buildGraph();
    if (!graph) return; // JSON inválido já avisou
    setSaving(true);
    try {
      const result = await saveWorkflowVersion(id, { graph, trigger, note: saveNote.trim() || undefined });
      toast.success(`v${result.version} salva. Ela ainda não está no ar — use Ligar quando quiser.`);
      (result.warnings || []).forEach((w) => toast.warn(w));
      setSaveOpen(false);
      setSaveNote('');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  function openSave() {
    if (!rfNodes.length) { toast.error('O fluxo precisa de pelo menos um passo.'); return; }
    if (!buildGraph()) return; // valida os rascunhos JSON antes de pedir a nota
    setSaveOpen(true);
  }

  async function openVersions() {
    try {
      const { items } = await listWorkflowVersions(id);
      setVersions(items);
      setVersionsOpen(true);
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function confirmPower() {
    setPublishing(true);
    try {
      if (powerConfirm === 'on') {
        const v = versions[0]?.version ?? workflow?.current_version ?? 0;
        if (!v) { toast.error('Salve uma versão antes de ligar o fluxo.'); return; }
        await publishWorkflow(id, v);
        toast.success('Fluxo ligado — vai rodar quando o gatilho acontecer.');
      } else {
        await unpublishWorkflow(id);
        toast.success('Fluxo desligado — parou de rodar. Continua salvo.');
      }
      setPowerConfirm(null);
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setPublishing(false);
    }
  }

  async function handleExport() {
    setExporting(true);
    try {
      const data = await exportWorkflow(id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fluxo-${(workflow?.name || 'export').toLowerCase().replace(/\s+/g, '-')}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Arquivo baixado — ele não carrega senhas nem chaves.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setExporting(false);
    }
  }

  if (loading || !workflow) {
    return (
      <Screen as="div" className="space-y-6">
        <PageHeader title="Carregando…" />
        <Spinner size="lg" center />
      </Screen>
    );
  }

  const ligado = workflow.status === 'PUBLISHED';
  const proximaVersao = (versions[0]?.version ?? 0) + 1;

  return (
    <Screen as="div" className="space-y-3">
      <PageHeader
        title={workflow.name}
        subtitle={workflow.description || undefined}
        actions={
          <>
            <Button variant="ghost" icon="arrow-left" title="Voltar para a lista de fluxos" onClick={() => navigate('/automacao/fluxos')}>
              Voltar
            </Button>
            <Button variant="secondary" icon="zap" title="Escolher o que dispara este fluxo" onClick={() => setTriggerOpen(true)}>
              Gatilho
            </Button>
            <Button variant="secondary" icon="download" loading={exporting} title="Baixa uma cópia do fluxo, sem senhas nem chaves" onClick={handleExport}>
              Exportar
            </Button>
            <Button variant="secondary" icon="history" title="Ver as versões salvas — pôr no ar ou voltar para uma anterior" onClick={openVersions}>
              Versões
            </Button>
            {can('automation.workflows.execute') && (
              <Button variant="secondary" icon="play" title="Roda o fluxo agora, com opção de só simular" onClick={() => setExecuteOpen(true)}>
                Rodar agora
              </Button>
            )}
            {can('automation.workflows.publish') && (
              <Button
                variant={ligado ? 'danger' : 'secondary'}
                icon="power"
                disabled={publishing}
                title={ligado
                  ? 'Desliga: o fluxo para de rodar (continua salvo)'
                  : 'Liga: o fluxo passa a rodar quando o gatilho acontecer'}
                onClick={() => setPowerConfirm(ligado ? 'off' : 'on')}
              >
                {ligado ? 'Desligar' : 'Ligar'}
              </Button>
            )}
            {canWrite && (
              <Button variant="primary" icon="save" title="Guarda o desenho como uma versão nova — o histórico não se perde" onClick={openSave}>
                Salvar versão
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        {/* Duas VISTAS do mesmo fluxo — alternador, não navegação para outro lugar. */}
        <SegmentedControl
          items={[{ id: 'canvas', label: 'Desenho' }, { id: 'lista', label: 'Lista' }]}
          value="canvas"
          onChange={(v) => { if (v === 'lista') navigate(`/automacao/fluxos/${id}/lista`); }}
        />
        <WorkflowStatusBadge status={workflow.status} />
        {workflow.current_version > 0 && <Badge tone="info">v{workflow.current_version} no ar</Badge>}
        {dirty && <Badge tone="warning">alterações ainda não salvas</Badge>}
      </div>

      {/* Editor: paleta + canvas + inspetor */}
      <div style={{
        display: 'flex', height: 'calc(100dvh - 240px)', minHeight: 420,
        border: '1px solid hsl(var(--border))', borderRadius: 12, overflow: 'hidden',
      }}>
        {canWrite && (paletteOpen ? (
          <div style={{ width: 200, borderRight: '1px solid hsl(var(--border))', background: 'hsl(var(--card))', display: 'flex', flexDirection: 'column' }}>
            <div className="flex items-center justify-between" style={{ padding: '6px 8px', borderBottom: '1px solid hsl(var(--border))' }}>
              <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', margin: 0, color: 'hsl(var(--muted-foreground))' }}>
                Passos disponíveis
              </p>
              <IconButton icon="chevron-left" aria-label="Recolher a lista de passos" title="Recolher" onClick={() => setPaletteOpen(false)} />
            </div>
            <div style={{ overflowY: 'auto', padding: 8 }}>
              {groupByCategory(catalog).map(([cat, items]) => {
                const open = openCat === cat;
                return (
                  <div key={cat} style={{ marginBottom: 4 }}>
                    <button
                      type="button"
                      onClick={() => setOpenCat(open ? null : cat)}
                      aria-expanded={open}
                      className="w-full flex items-center justify-between"
                      style={{
                        padding: '6px', borderRadius: 6, fontSize: 10, fontWeight: 700,
                        textTransform: 'uppercase', letterSpacing: '.08em',
                        color: 'hsl(var(--muted-foreground))', background: open ? 'hsl(var(--primary) / 0.2)' : 'transparent',
                        border: 'none', cursor: 'pointer', font: 'inherit',
                      }}
                    >
                      <span>{cat}</span>
                      <DSIcon name="chevron-down" size="sm" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
                    </button>
                    {open && (
                      <div style={{ paddingTop: 4, paddingBottom: 4 }}>
                        {items.map((def) => (
                          <button
                            key={def.type}
                            type="button"
                            onClick={() => addNode(def)}
                            title={def.description}
                            className="w-full text-left flex items-center gap-1"
                            style={{
                              fontSize: 11, borderRadius: 6, padding: '6px 8px', marginBottom: 4,
                              background: 'hsl(var(--card))',
                              border: '1px solid hsl(var(--border))',
                              color: 'hsl(var(--muted-foreground))', cursor: 'pointer', font: 'inherit',
                            }}
                          >
                            <DSIcon name="plus" size="sm" className="shrink-0" />
                            <span className="truncate">{def.label || def.type}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <CollapsedRail side="left" icon="layers" label="Passos" onExpand={() => setPaletteOpen(true)} />
        ))}

        {/* Canvas */}
        <div ref={flowWrapRef} style={{ flex: 1, position: 'relative', minWidth: 0 }}>
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={NODE_TYPES}
            onSelectionChange={({ nodes: sel }) => setSelId(sel?.[0]?.id ?? null)}
            nodesDraggable={canWrite}
            nodesConnectable={canWrite}
            elementsSelectable
            fitView
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={18} color="hsl(var(--border))" />
            <Controls
              showInteractive={false}
              style={{ borderRadius: 8, overflow: 'hidden', border: '1px solid hsl(var(--border))' }}
            />
            <MiniMap
              pannable zoomable
              style={{ width: 132, height: 88, background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
              nodeColor="hsl(var(--border))"
              nodeStrokeColor="hsl(var(--muted-foreground))"
              maskColor="color-mix(in srgb, hsl(var(--muted-foreground)) 14%, transparent)"
            />
          </ReactFlow>
        </div>

        {/* Inspetor — propriedades do passo selecionado. Fixo de propósito: num
            canvas, cobrir o desenho tira o contexto de que se precisa. */}
        {inspectorOpen ? (
          <div style={{ width: 320, borderLeft: '1px solid hsl(var(--border))', background: 'hsl(var(--card))', display: 'flex', flexDirection: 'column' }}>
            <div className="flex items-center justify-between" style={{ padding: '6px 8px', borderBottom: '1px solid hsl(var(--border))' }}>
              <p style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.08em', margin: 0, color: 'hsl(var(--muted-foreground))' }}>
                Propriedades
              </p>
              <IconButton icon="chevron-right" aria-label="Recolher as propriedades" title="Recolher" onClick={() => setInspectorOpen(false)} />
            </div>
            <div style={{ overflowY: 'auto', padding: 12 }}>
              {!selected ? (
                <p style={{ fontSize: 12, margin: 0, color: 'hsl(var(--muted-foreground))' }}>
                  Clique num passo do desenho para configurar.
                </p>
              ) : (
                <div className="space-y-4">
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
                      {selectedDef?.label || 'Passo'}
                    </p>
                    {selectedDef?.description && (
                      <p style={{ fontSize: 11, margin: '2px 0 0', color: 'hsl(var(--muted-foreground))' }}>{selectedDef.description}</p>
                    )}
                  </div>

                  <Field label="Nome do passo" hint="Só para você reconhecer o passo no desenho.">
                    <Input
                      value={selected.data.name ?? ''}
                      placeholder={selectedDef?.label}
                      disabled={!canWrite}
                      onChange={(e) => setNodeName(e.target.value)}
                    />
                  </Field>

                  {!selectedDef ? (
                    <p style={{ fontSize: 12, margin: 0, color: 'hsl(var(--muted-foreground))' }}>
                      Este passo não existe mais no sistema — remova-o ou troque por outro.
                    </p>
                  ) : (selectedDef.fields || []).length === 0 ? (
                    <p style={{ fontSize: 12, margin: 0, color: 'hsl(var(--muted-foreground))' }}>
                      Este passo não precisa de configuração.
                    </p>
                  ) : (
                    <>
                      <p style={{ fontSize: 11, margin: 0, color: 'hsl(var(--muted-foreground))' }}>
                        Nos campos de texto você pode inserir dados do fluxo entre chaves duplas — por
                        exemplo {'{{input.phone}}'} ou {'{{vars.passo_1.status}}'}.
                      </p>
                      <NodeFields
                        key={selected.id}
                        fields={selectedDef.fields}
                        config={selected.data.config || {}}
                        jsonDrafts={selectedJsonDrafts}
                        refs={refs}
                        disabled={!canWrite}
                        onValue={setField}
                        onJsonDraft={setJsonDraft}
                      />
                    </>
                  )}

                  {canWrite && (
                    <Button variant="secondary" icon="trash" size="sm" className="w-full" onClick={() => setRemoving(true)}>
                      Remover passo
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <CollapsedRail side="right" icon="sliders" label="Propriedades" onExpand={() => setInspectorOpen(true)} />
        )}
      </div>

      <p style={{ fontSize: 11, margin: 0, color: 'hsl(var(--muted-foreground))' }}>
        Clique num passo para configurar. Arraste dos pontos à direita de um passo até outro para ligá-los;
        a saída "erro"/"falso" cria um caminho alternativo.
      </p>

      {/* Gatilho: campos curtos, sem texto longo → Modal é o container certo.
          (No editor em lista o gatilho é um card fixo — aqui não há espaço para
          um card sem tirar o desenho da tela.) */}
      <Modal open={triggerOpen} onClose={() => setTriggerOpen(false)} title="O que dispara este fluxo" maxWidth={560}>
        <TriggerEditor
          trigger={trigger}
          onChange={(t) => { setTrigger(t); setDirty(true); }}
          webhookToken={workflow.webhook_token}
        />
      </Modal>

      <ConfirmDialog
        open={removing}
        danger
        title="Remover passo"
        message={`Tirar o passo "${selected?.data.name || ''}" do desenho? A versão que está no ar continua como está — a remoção só vale quando você salvar uma versão nova.`}
        confirmLabel="Remover"
        onClose={() => setRemoving(false)}
        onConfirm={removeSelected}
      />

      {/* Ligar/Desligar: os 5 patrasques nos DOIS sentidos. Desligar rodava direto
          no clique, sem confirmação — e é o que para um fluxo em produção. */}
      <ConfirmDialog
        open={!!powerConfirm}
        danger={powerConfirm === 'off'}
        loading={publishing}
        title={powerConfirm === 'off' ? 'Desligar o fluxo' : 'Ligar o fluxo'}
        message={
          powerConfirm === 'off'
            ? `Desligar "${workflow.name}"? Ele para de rodar quando o gatilho acontecer. Nada é apagado — o fluxo e o histórico ficam, e você pode ligar de novo depois.`
            : `Ligar "${workflow.name}"? Ele passa a rodar automaticamente quando o gatilho acontecer.${dirty ? ' Atenção: há alterações não salvas no desenho — elas NÃO entram até você salvar uma versão nova.' : ''}`
        }
        confirmLabel={powerConfirm === 'off' ? 'Desligar' : 'Ligar'}
        onClose={() => setPowerConfirm(null)}
        onConfirm={confirmPower}
      />

      {/* Só um Input (a anotação) → Modal. */}
      <Modal
        open={saveOpen}
        onClose={saving ? undefined : () => setSaveOpen(false)}
        title={`Salvar como v${proximaVersao}`}
        maxWidth={460}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSaveOpen(false)} disabled={saving}>Cancelar</Button>
            <Button variant="primary" loading={saving} onClick={handleSaveVersion}>Salvar v{proximaVersao}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <p style={{ fontSize: 13, margin: 0, color: 'hsl(var(--muted-foreground))' }}>
            Salvar cria a <strong>v{proximaVersao}</strong> e não muda o que está no ar. Para pôr essa versão em uso, use <strong>Ligar</strong> (ou escolha outra em Versões).
          </p>
          <Field label="O que mudou" hint="Aparece no histórico — ajuda a saber por que essa versão existe.">
            <Input value={saveNote} onChange={(e) => setSaveNote(e.target.value)} placeholder="Ex.: reorganiza o desenho e acrescenta o assistente" />
          </Field>
        </div>
      </Modal>

      <VersionsModal
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        workflow={workflow}
        versions={versions}
        onPublished={() => { setVersionsOpen(false); load(); }}
      />
      <ExecuteDrawer open={executeOpen} onClose={() => setExecuteOpen(false)} workflow={workflow} />
    </Screen>
  );
}

export default function FluxoCanvas() {
  return (
    <ReactFlowProvider>
      <FluxoCanvasInner />
    </ReactFlowProvider>
  );
}
