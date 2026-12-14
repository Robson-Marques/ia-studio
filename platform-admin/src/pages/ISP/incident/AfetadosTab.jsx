import React, { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Field,
  Input,
  Modal,
  NumericInput,
  Spinner,
  useToast,
  ConfirmDialog,
  FormRow,
} from '@/components/ds';
import { dispatchIncident, listTargets, resolveAffected, updateTargets } from '../../../services/isp';

export default function AfetadosTab({ incidentId, incident, canWrite, canDispatch, onChanged }) {
  const toast = useToast();
  const [targets, setTargets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(false);
  const [manual, setManual] = useState({ customer_ref: '', name: '', phone: '' });
  const [linking, setLinking] = useState(false);

  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [dispatchConfirm, setDispatchConfirm] = useState(false);
  const [rate, setRate] = useState(5);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const { items } = await listTargets(incidentId);
      setTargets(items);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [incidentId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleResolve() {
    setResolving(true);
    try {
      const res = await resolveAffected(incidentId);
      toast.success(`Afetados atualizados — ${res?.summary?.offline ?? 0} sem conexão de ${res?.summary?.total ?? 0}.`);
      await load();
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setResolving(false);
    }
  }

  async function toggleInclude(t) {
    const body = t.included ? { excluded_ids: [t.id] } : { included_ids: [t.id] };
    try {
      await updateTargets(incidentId, body);
      setTargets((prev) => prev.map((x) => (x.id === t.id ? { ...x, included: !x.included } : x)));
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function addManual() {
    if (!manual.customer_ref.trim()) {
      toast.error('Informe o login ou CPF do cliente.');
      return;
    }
    setLinking(true);
    try {
      await updateTargets(incidentId, { manual: [manual] });
      setManual({ customer_ref: '', name: '', phone: '' });
      toast.success('Cliente incluído.');
      await load();
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLinking(false);
    }
  }

  async function runDispatch() {
    setBusy(true);
    try {
      const res = await dispatchIncident(incidentId, { confirm: true, rate_per_sec: rate });
      toast.success(
        `Disparo aceito pela Central — ${res?.queued ?? 0} na fila, ${res?.failed ?? 0} falha(s). Consulte o estado final das mensagens após o processamento.`,
      );
      setDispatchConfirm(false);
      setDispatchOpen(false);
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  const included = targets.filter((t) => t.included).length;
  const isProactive = incident?.comm_mode !== 'REACTIVE';
  const canFire = canDispatch && incident?.status === 'ACTIVE' && isProactive;

  // Coluna "Incluir": checkbox por linha porque é EDIÇÃO de um campo do
  // registro (incluir/excluir do disparo), não seleção para uma ação em lote —
  // por isso não usa `bulkActions`. A distinção está na taxonomia do DS: a
  // barra de lote é para AGIR sobre registros; aqui o clique grava um dado.
  const columns = [
    {
      key: 'included',
      header: 'Incluir',
      render: (t) => (
        <input
          type="checkbox"
          className="su-checkbox"
          checked={!!t.included}
          disabled={!canWrite}
          onChange={() => toggleInclude(t)}
          aria-label={`Incluir ${t.name || t.customer_ref} no disparo`}
        />
      ),
    },
    {
      key: 'customer',
      header: 'Cliente',
      render: (t) => (
        <div>
          <div style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--foreground))' }}>{t.customer_ref}</div>
          {t.name && <div style={{ fontSize: 11, color: 'hsl(var(--muted-foreground))' }}>{t.name}</div>}
        </div>
      ),
    },
    { key: 'phone', header: 'Telefone', render: (t) => t.phone || '—' },
    { key: 'last_status', header: 'Conexão', render: (t) => t.last_status || '—' },
    {
      key: 'source',
      header: 'Origem',
      render: (t) => (
        <Badge tone={t.source === 'MANUAL' ? 'warning' : 'neutral'}>
          {t.source === 'MANUAL' ? 'Incluído à mão' : 'Pelo escopo'}
        </Badge>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <div style={{ padding: 20 }} className="flex flex-wrap items-center gap-3">
          <p style={{ fontSize: 13, color: 'hsl(var(--muted-foreground))', margin: 0, flex: 1, minWidth: 240 }}>
            <strong>{included}</strong> de {targets.length} vão receber o aviso. Desmarque quem não deve receber ou
            inclua alguém de fora da região.
          </p>
          {canWrite && (
            <Button variant="secondary" icon="refresh" loading={resolving} onClick={handleResolve}>
              {resolving ? 'Buscando…' : 'Buscar afetados no ERP'}
            </Button>
          )}
          {canFire && (
            <Button
              variant="danger"
              icon="send"
              title="Enviar o aviso por WhatsApp a todos os incluídos"
              onClick={() => setDispatchOpen(true)}
            >
              Disparar aviso
            </Button>
          )}
        </div>
      </Card>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : !targets.length ? (
        <Card>
          <EmptyState
            icon="users"
            title="Nenhum afetado mapeado"
            description="Use “Buscar afetados no ERP” para encontrar quem está na região do escopo, ou inclua um cliente à mão abaixo."
          />
        </Card>
      ) : (
        <DataTable columns={columns} rows={targets} getRowId={(t) => t.id} />
      )}

      {canWrite && (
        <Card>
          <div style={{ padding: 20 }} className="space-y-3">
            <div>
              <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
                Incluir um cliente à mão
              </h2>
              <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: '4px 0 0' }}>
                Para quem está afetado mas não caiu no escopo — ex.: cliente de outra região atendido pelo mesmo
                equipamento.
              </p>
            </div>
            {/* `FormRow` do DS (v1.2.49): a grade de 4 colunas punha o BOTÃO
                como quarta coluna e o alinhava pela base — em tela média a linha
                quebrava e ele descia sozinho. Aqui ele é a ação da linha, não um
                campo, e cai na altura dos controles por medição. */}
            <FormRow
              action={
                <Button variant="secondary" icon="plus" loading={linking} onClick={addManual}>
                  Incluir
                </Button>
              }
            >
              <Field grow label="Login ou CPF">
                <Input
                  value={manual.customer_ref}
                  onChange={(e) => setManual((m) => ({ ...m, customer_ref: e.target.value }))}
                />
              </Field>
              <Field label="Nome">
                <Input value={manual.name} onChange={(e) => setManual((m) => ({ ...m, name: e.target.value }))} />
              </Field>
              <Field label="Telefone">
                <Input value={manual.phone} onChange={(e) => setManual((m) => ({ ...m, phone: e.target.value }))} />
              </Field>
            </FormRow>
          </div>
        </Card>
      )}

      {/* Passo do disparo: só tem NumericInput — respeita a regra do Modal. */}
      <Modal
        open={dispatchOpen}
        onClose={busy ? undefined : () => setDispatchOpen(false)}
        title="Disparar aviso"
        maxWidth={460}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDispatchOpen(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="danger" icon="send" onClick={() => setDispatchConfirm(true)} disabled={busy}>
              Continuar
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p style={{ fontSize: 14, color: 'hsl(var(--muted-foreground))', margin: 0 }}>
            O aviso vai por WhatsApp para os <strong>{included}</strong> clientes incluídos. O limite por segundo evita
            que a operadora bloqueie o número por volume.
          </p>
          <div style={{ maxWidth: 220 }}>
            <Field label="Mensagens por segundo" hint="Entre 1 e 60. Recomendado: 5.">
              <NumericInput value={rate} onChange={(v) => setRate(v)} min={1} max={60} step={1} fullWidth />
            </Field>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={dispatchConfirm}
        onClose={() => setDispatchConfirm(false)}
        onConfirm={runDispatch}
        loading={busy}
        danger
        title="Confirmar o disparo"
        confirmLabel="Disparar agora"
        message={`Isto envia mensagem de WhatsApp de verdade para ${included} cliente(s), a ${rate} por segundo. Mensagem enviada não volta atrás. Confirma?`}
      />
    </div>
  );
}
