import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, ConfirmDialog, CopyButton, ListScreen, useToast } from '@/components/ds';
import { listInvites, revokeInvite } from '../../services/invites';
import { usePermissions } from '../../hooks/usePermissions';
import { formatDateTime } from '../../lib/format';
import FormConvite from './FormConvite';
import { SUBTITLE } from './constants';

export default function AbaConvites({ profiles, seg }) {
  const toast = useToast();
  const { can } = usePermissions();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [criando, setCriando] = useState(false);
  const [revogar, setRevogar] = useState(null); // { ids, clear }
  const [agindo, setAgindo] = useState(false);
  const [q, setQ] = useState('');

  const podeConvidar = can('core.invites.write');

  const filtrados = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return items;
    return items.filter((inv) => (inv.email || '').toLowerCase().includes(term));
  }, [items, q]);

  async function load() {
    setLoading(true);
    try {
      const { items: list } = await listInvites();
      setItems(list);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const linkDoConvite = (inv) => `${window.location.origin}/convite/${inv.token || inv.invite_token || inv.id}`;

  const perfilDe = (inv) =>
    inv.profile?.name || inv.profile_name || profiles.find((p) => p.id === inv.profile_id)?.name || '—';

  const situacao = (inv) => inv.status || (inv.accepted_at ? 'ACCEPTED' : 'PENDING');
  const pendente = (inv) => situacao(inv) === 'PENDING';

  const badge = (inv) => {
    const s = situacao(inv);
    if (s === 'ACCEPTED') return <Badge tone="success">aceito</Badge>;
    if (s === 'REVOKED') return <Badge tone="neutral">cancelado</Badge>;
    if (s === 'EXPIRED') return <Badge tone="danger">venceu</Badge>;
    return <Badge tone="warning">esperando</Badge>;
  };

  async function confirmarRevogacao() {
    if (!revogar) return;
    const { ids, clear } = revogar;
    setAgindo(true);
    let ok = 0;
    const falhas = [];
    for (const id of ids) {
      try { await revokeInvite(id); ok += 1; }
      catch (err) { falhas.push(err.message); }
    }
    setAgindo(false);
    setRevogar(null);
    clear?.();
    if (ok) toast.success(ok === 1 ? 'Convite cancelado.' : `${ok} convites cancelados.`);
    if (falhas.length) toast.error(`${falhas.length} não deram: ${falhas[0]}`);
    load();
  }

  const columns = [
    { key: 'email', header: 'Convidado', render: (inv) => (
      <span style={{ fontWeight: 500, color: 'hsl(var(--foreground))' }}>{inv.email}</span>
    ) },
    { key: 'profile', header: 'Vai entrar como', render: (inv) => perfilDe(inv) },
    { key: 'status', header: 'Situação', render: (inv) => badge(inv) },
    { key: 'created', header: 'Convidado em', render: (inv) => formatDateTime(inv.created_at) },
    // O link fica na linha porque é o único caminho para a pessoa receber o
    // convite — o sistema não dispara e-mail por conta.
    { key: 'link', header: 'Link', align: 'right', render: (inv) => (
      pendente(inv)
        ? <CopyButton value={linkDoConvite(inv)} title="Copiar o link deste convite" />
        : <span style={{ color: 'hsl(var(--muted-foreground))' }}>—</span>
    ) },
  ];

  const bulkActions = (ids, clear) => {
    if (!podeConvidar) return null;
    const sel = items.filter((inv) => ids.includes(inv.id));
    if (!sel.length || !sel.every(pendente)) return null;
    return (
      <Button
        variant="ghost"
        icon="trash"
        title="O link para de funcionar na hora"
        onClick={() => setRevogar({ ids, clear })}
      >
        Cancelar convite
      </Button>
    );
  };

  const varios = (revogar?.ids.length || 0) > 1;
  const novoConvite = podeConvidar ? (
    <Button variant="primary" icon="plus" onClick={() => setCriando(true)}>Novo convite</Button>
  ) : null;

  return (
    <>
      <ListScreen
        title="Pessoas e convites"
        subtitle={SUBTITLE}
        {...seg}
        primaryAction={novoConvite}
        search={q}
        onSearch={setQ}
        searchPlaceholder="Buscar convite…"
        loading={loading && !items.length}
        columns={columns}
        rows={filtrados}
        getRowId={(inv) => inv.id}
        bulkActions={bulkActions}
        summary={filtrados.length ? (filtrados.length === 1 ? '1 convite' : `${filtrados.length} convites`) : undefined}
        filterActive={!!q.trim()}
        emptyNew={{
          icon: 'mail',
          title: 'Nenhum convite',
          description: 'No convite você escolhe o e-mail e o perfil; a pessoa cria a própria senha ao aceitar. O link tem que ser enviado por você — o sistema não manda e-mail sozinho.',
          action: novoConvite,
        }}
        emptyFiltered={{ title: 'Nenhum convite encontrado', description: 'Nenhum convite com esse e-mail.', onClear: () => setQ('') }}
      />

      <FormConvite
        open={criando}
        profiles={profiles}
        onClose={() => setCriando(false)}
        onSaved={() => load()}
      />

      <ConfirmDialog
        open={Boolean(revogar)}
        danger
        loading={agindo}
        title="Cancelar convite"
        message={
          varios
            ? `Cancelar os ${revogar.ids.length} convites selecionados? Os links param de funcionar na hora — se a pessoa tentar usar, não entra.`
            : 'Cancelar este convite? O link para de funcionar na hora — se a pessoa tentar usar, não entra. Dá para convidar de novo depois.'
        }
        confirmLabel="Cancelar convite"
        onClose={() => !agindo && setRevogar(null)}
        onConfirm={confirmarRevogacao}
      />
    </>
  );
}
