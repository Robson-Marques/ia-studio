import React, { useEffect, useState } from 'react';
import { Screen, PageHeader, useToast, Spinner } from '@/components/ds';
import {
  discoverOsResources, getOsConfig, saveOsConfig,
  getFilaMapping, saveFilaMapping,
  getBoletoMax, saveBoletoMax,
  getPagamentoConfig, savePagamentoConfig,
  getPlantaoConfig, savePlantaoConfig,
  getEncerramentoTecnico, saveEncerramentoTecnico,
} from '../../services/isp';
import { listQueues, listTeams } from '../../services/attendance';
import { usePermissions } from '../../hooks/usePermissions';
import OsTicketMappingCard from './AberturaChamado/OsTicketMappingCard';
import QueueMappingCard from './AberturaChamado/QueueMappingCard';
import BoletoLimitCard from './AberturaChamado/BoletoLimitCard';
import ClosingTechnicianCard from './AberturaChamado/ClosingTechnicianCard';
import PaymentLinkCard from './AberturaChamado/PaymentLinkCard';
import OnCallTeamCard from './AberturaChamado/OnCallTeamCard';

// ISP/AberturaChamado — 2ª tela da família ISP migrada pro DS (v0.9.92).
//
// É uma tela de CONFIGURAÇÃO com seis assuntos independentes, cada um com seu
// próprio endpoint de gravação. Por isso cada `Card` tem o seu botão de salvar:
// não é violação de P6 (uma primária por contexto) — cada card É um contexto, e
// o rótulo diz o que salva ("Salvar filas", "Salvar boletos") em vez de um
// "Salvar" ambíguo. Um botão único no topo daria a impressão falsa de que tudo
// grava junto, e um erro num assunto derrubaria a gravação dos outros.
//
// Migração: `<select className="input">` e `<input className="input">` crus (a
// classe legada do projeto) viraram `Select`/`Input` do DS dentro de `Field`;
// os `<label>` montados à mão viraram o próprio `Field` (rótulo + hint).
//
// **A estrela virou radio.** "Qual par é o padrão de suporte" é escolha ÚNICA —
// e pela regra do DS (v1.2.15) escolha única tem forma de círculo. A estrela
// amarela (`#f59e0b` hardcoded) não dizia "só um" nem era focável por teclado.

export default function AberturaChamado() {
  const toast = useToast();
  const { can } = usePermissions();
  const canManage = can('isp.incidents.write');

  const [loading, setLoading] = useState(true);
  const [connectionId, setConnectionId] = useState(null);

  // Pares setor↔assunto
  const [setores, setSetores] = useState([]);
  const [assuntos, setAssuntos] = useState([]);
  const [pairs, setPairs] = useState([]);
  const [saving, setSaving] = useState(false);

  // Filas
  const [queues, setQueues] = useState([]);
  const [filaSuporte, setFilaSuporte] = useState('');
  const [filaFinanceiro, setFilaFinanceiro] = useState('');
  const [savingFilas, setSavingFilas] = useState(false);

  // Boletos
  const [boletoMax, setBoletoMax] = useState(3);
  const [savingBoleto, setSavingBoleto] = useState(false);

  // Link de pagamento
  const [pagTtl, setPagTtl] = useState(24);
  const [pagBaseUrl, setPagBaseUrl] = useState('');
  const [savingPag, setSavingPag] = useState(false);

  // Plantão
  const [teams, setTeams] = useState([]);
  const [plantao, setPlantao] = useState({ team_id: '', limiar_pct: 40, template: '', cooldown_min: 60 });
  const [savingPlantao, setSavingPlantao] = useState(false);

  // Técnico do encerramento de O.S.
  const [encTecnico, setEncTecnico] = useState('');
  const [savingEncTecnico, setSavingEncTecnico] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const disc = await discoverOsResources();
      setSetores(disc?.setores ?? []);
      setAssuntos(disc?.assuntos ?? []);
      setConnectionId(disc?.connection_id ?? null);
      if (disc?.connection_id) {
        const cfg = await getOsConfig(disc.connection_id);
        setPairs((cfg || []).map((c) => ({ setor_id: c.setor_id, assunto_id: c.assunto_id, is_default: !!c.is_default })));
      }
      const [qs, map, bmax, pag, tms, plt, enc] = await Promise.all([
        listQueues(), getFilaMapping(), getBoletoMax(), getPagamentoConfig(), listTeams(), getPlantaoConfig(), getEncerramentoTecnico(),
      ]);
      setQueues(qs || []);
      setFilaSuporte(map?.suporte || '');
      setFilaFinanceiro(map?.financeiro || '');
      setBoletoMax(Number.isFinite(bmax) ? bmax : 3);
      setPagTtl(pag?.ttl_horas || 24);
      setPagBaseUrl(pag?.base_url || '');
      setTeams(tms || []);
      setPlantao({
        team_id: plt?.team_id || '',
        limiar_pct: plt?.limiar_pct || 40,
        template: plt?.template || '',
        cooldown_min: plt?.cooldown_min ?? 60,
      });
      setEncTecnico(enc?.tecnico_id || '');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Pares setor ↔ assunto ──
  const addPair = () => setPairs((p) => [...p, { setor_id: '', assunto_id: '', is_default: p.length === 0 }]);
  const updatePair = (i, field, value) => setPairs((p) => p.map((x, idx) => (idx === i ? { ...x, [field]: value } : x)));
  const setDefault = (i) => setPairs((p) => p.map((x, idx) => ({ ...x, is_default: idx === i })));
  const removePair = (i) => setPairs((p) => p.filter((_, idx) => idx !== i));

  async function handleSavePairs() {
    if (!connectionId) { toast.error('Nenhuma conexão de provedor encontrada.'); return; }
    const valid = pairs.filter((p) => p.setor_id && p.assunto_id);
    if (pairs.length && valid.length !== pairs.length) {
      toast.error('Preencha departamento e assunto em todas as linhas.'); return;
    }
    if (valid.length && !valid.some((p) => p.is_default)) valid[0].is_default = true;
    setSaving(true);
    try {
      const setorNome = (id) => setores.find((s) => String(s.id) === String(id))?.name ?? null;
      const assuntoNome = (id) => assuntos.find((a) => String(a.id) === String(id))?.name ?? null;
      await saveOsConfig(connectionId, valid.map((p) => ({
        setor_id: p.setor_id,
        setor_nome: setorNome(p.setor_id),
        assunto_id: p.assunto_id,
        assunto_nome: assuntoNome(p.assunto_id),
        is_default: !!p.is_default,
        active: true,
      })));
      toast.success('Configuração de abertura de chamado salva.');
      await load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveFilas() {
    setSavingFilas(true);
    try {
      await saveFilaMapping({ suporte: filaSuporte || null, financeiro: filaFinanceiro || null });
      toast.success('Filas de setor salvas.');
    } catch (err) { toast.error(err.message); }
    finally { setSavingFilas(false); }
  }

  async function handleSaveBoleto() {
    setSavingBoleto(true);
    try {
      const saved = await saveBoletoMax(Number(boletoMax));
      if (Number.isFinite(saved)) setBoletoMax(saved);
      toast.success('Limite de boletos salvo.');
    } catch (err) { toast.error(err.message); }
    finally { setSavingBoleto(false); }
  }

  async function handleSaveEncTecnico() {
    const v = String(encTecnico || '').trim();
    if (v && !/^\d+$/.test(v)) { toast.error('O id do técnico deve ser numérico.'); return; }
    setSavingEncTecnico(true);
    try {
      const saved = await saveEncerramentoTecnico(v || null);
      setEncTecnico(saved?.tecnico_id || '');
      toast.success('Técnico do encerramento salvo.');
    } catch (err) { toast.error(err.message); }
    finally { setSavingEncTecnico(false); }
  }

  async function handleSavePag() {
    const url = pagBaseUrl.trim();
    if (url && !/^https?:\/\//i.test(url)) {
      toast.error('O endereço público deve começar com http:// ou https://'); return;
    }
    setSavingPag(true);
    try {
      const saved = await savePagamentoConfig({ ttl_horas: Number(pagTtl), base_url: url });
      if (saved) { setPagTtl(saved.ttl_horas || 24); setPagBaseUrl(saved.base_url || ''); }
      toast.success('Link de pagamento salvo.');
    } catch (err) { toast.error(err.message); }
    finally { setSavingPag(false); }
  }

  async function handleSavePlantao() {
    setSavingPlantao(true);
    try {
      const saved = await savePlantaoConfig({
        team_id: plantao.team_id || null,
        limiar_pct: Number(plantao.limiar_pct),
        template: plantao.template || null,
        cooldown_min: Number(plantao.cooldown_min),
      });
      if (saved) {
        setPlantao({
          team_id: saved.team_id || '',
          limiar_pct: saved.limiar_pct || 40,
          template: saved.template || '',
          cooldown_min: saved.cooldown_min ?? 60,
        });
      }
      toast.success('Equipe de plantão salva.');
    } catch (err) { toast.error(err.message); }
    finally { setSavingPlantao(false); }
  }

  if (loading) {
    return (
      <Screen as="div" className="space-y-6">
        <PageHeader title="Carregando…" />
        <Spinner size="lg" center />
      </Screen>
    );
  }

  const semRecursos = !setores.length && !assuntos.length;

  return (
    <Screen as="div" className="space-y-6">
      <PageHeader
        title="Abertura de chamado"
        subtitle="O que o assistente usa quando precisa abrir um chamado, encaminhar a conversa, mandar boleto ou avisar a equipe."
      />

      {/* ── Departamento e assunto do chamado ── */}
      <OsTicketMappingCard setores={setores} assuntos={assuntos} pairs={pairs} semRecursos={semRecursos} canManage={canManage} removePair={removePair} updatePair={updatePair} setDefault={setDefault} addPair={addPair} saving={saving} handleSavePairs={handleSavePairs} />

      {/* ── Filas de setor ── */}
      <QueueMappingCard queues={queues} filaSuporte={filaSuporte} filaFinanceiro={filaFinanceiro} setFilaSuporte={setFilaSuporte} setFilaFinanceiro={setFilaFinanceiro} canManage={canManage} savingFilas={savingFilas} handleSaveFilas={handleSaveFilas} />

      {/* ── Envio de boletos ── */}
      <BoletoLimitCard boletoMax={boletoMax} setBoletoMax={setBoletoMax} canManage={canManage} savingBoleto={savingBoleto} handleSaveBoleto={handleSaveBoleto} />

      {/* ── Técnico do encerramento ── */}
      <ClosingTechnicianCard encTecnico={encTecnico} setEncTecnico={setEncTecnico} canManage={canManage} savingEncTecnico={savingEncTecnico} handleSaveEncTecnico={handleSaveEncTecnico} />

      {/* ── Link de pagamento ── */}
      <PaymentLinkCard pagTtl={pagTtl} setPagTtl={setPagTtl} pagBaseUrl={pagBaseUrl} setPagBaseUrl={setPagBaseUrl} canManage={canManage} savingPag={savingPag} handleSavePag={handleSavePag} />

      {/* ── Equipe de plantão ── */}
      <OnCallTeamCard plantao={plantao} setPlantao={setPlantao} teams={teams} canManage={canManage} savingPlantao={savingPlantao} handleSavePlantao={handleSavePlantao} />
    </Screen>
  );
}
