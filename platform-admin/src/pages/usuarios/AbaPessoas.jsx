import React, { useEffect, useMemo, useState } from 'react';
import { Badge, Button, ConfirmDialog, ListScreen, useToast } from '@/components/ds';
import { activateUser, inactivateUser, listUsers } from '../../services/users';
import { usePermissions } from '../../hooks/usePermissions';
import { formatDateTime } from '../../lib/format';
import FormPessoa from './FormPessoa';
import { POR_PAGINA, SUBTITLE } from './constants';

export default function AbaPessoas({ profiles, seg }) {
  const toast = useToast();
  const { can } = usePermissions();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null); // { editing? }
  const [acao, setAcao] = useState(null); // { tipo: 'inativar'|'reativar', ids, clear }
  const [agindo, setAgindo] = useState(false);

  const podeEscrever = can('core.users.write');
  const podeInativar = can('core.users.inactivate');

  async function load() {
    setLoading(true);
    try {
      const { items: list } = await listUsers();
      setItems(list);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filtradas = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return items;
    return items.filter((u) =>
      (u.name || '').toLowerCase().includes(term) ||
      (u.email || '').toLowerCase().includes(term));
  }, [items, q]);

  useEffect(() => { setPage(1); }, [q]);

  const pagina = useMemo(
    () => filtradas.slice((page - 1) * POR_PAGINA, page * POR_PAGINA),
    [filtradas, page],
  );

  const perfilDe = (u) =>
    u.profile?.name || u.profile_name || profiles.find((p) => p.id === u.profile_id)?.name || '—';

  const ativo = (u) => u.is_active !== false && u.status !== 'INACTIVE';

  async function confirmar() {
    if (!acao) return;
    const { tipo, ids, clear } = acao;
    setAgindo(true);
    let ok = 0;
    const falhas = [];
    for (const id of ids) {
      try {
        if (tipo === 'inativar') await inactivateUser(id);
        else await activateUser(id);
        ok += 1;
      } catch (err) {
        falhas.push(err.message);
      }
    }
    setAgindo(false);
    setAcao(null);
    clear?.();
    if (ok) {
      const verbo = tipo === 'inativar' ? 'sem acesso' : 'com acesso de volta';
      toast.success(ok === 1 ? `Pessoa ficou ${verbo}.` : `${ok} pessoas ficaram ${verbo}.`);
    }
    if (falhas.length) toast.error(`${falhas.length} não deram: ${falhas[0]}`);
    load();
  }

  const columns = [
    { key: 'name', header: 'Pessoa', render: (u) => (
      <div className="min-w-0">
        <p style={{ fontWeight: 500, margin: 0, color: 'hsl(var(--foreground))' }} className="truncate">
          {u.name || '—'}
        </p>
        <p style={{ fontSize: 12, margin: 0, color: 'hsl(var(--muted-foreground))' }} className="truncate">{u.email}</p>
      </div>
    ) },
    { key: 'profile', header: 'Perfil de acesso', render: (u) => perfilDe(u) },
    { key: 'status', header: 'Situação', render: (u) => (
      ativo(u) ? <Badge tone="success">com acesso</Badge> : <Badge tone="neutral">sem acesso</Badge>
    ) },
    { key: 'last', header: 'Última entrada', render: (u) => (u.last_login_at ? formatDateTime(u.last_login_at) : 'nunca entrou') },
  ];

  const bulkActions = (ids, clear) => {
    const sel = items.filter((u) => ids.includes(u.id));
    if (!sel.length) return null;
    const uma = sel.length === 1 ? sel[0] : null;
    return (
      <>
        {podeEscrever && uma && (
          <Button variant="ghost" icon="edit" onClick={() => setForm({ editing: uma })}>Editar</Button>
        )}
        {podeInativar && sel.every((u) => ativo(u)) && (
          <Button
            variant="ghost"
            icon="power"
            title="Bloqueia a entrada na hora — dá para liberar de novo depois"
            onClick={() => setAcao({ tipo: 'inativar', ids, clear })}
          >
            Tirar o acesso
          </Button>
        )}
        {podeInativar && sel.every((u) => !ativo(u)) && (
          <Button
            variant="ghost"
            icon="play"
            title="Libera a entrada na hora"
            onClick={() => setAcao({ tipo: 'reativar', ids, clear })}
          >
            Devolver o acesso
          </Button>
        )}
      </>
    );
  };

  const varias = (acao?.ids.length || 0) > 1;
  const novaPessoa = podeEscrever ? (
    <Button variant="primary" icon="plus" onClick={() => setForm({})}>Nova pessoa</Button>
  ) : null;

  return (
    <>
      <ListScreen
        title="Pessoas e convites"
        subtitle={SUBTITLE}
        {...seg}
        primaryAction={novaPessoa}
        search={q}
        onSearch={setQ}
        searchPlaceholder="Buscar pessoa…"
        loading={loading && !items.length}
        columns={columns}
        rows={pagina}
        getRowId={(u) => u.id}
        bulkActions={bulkActions}
        page={page}
        pageCount={Math.ceil(filtradas.length / POR_PAGINA)}
        onPage={setPage}
        summary={filtradas.length ? (filtradas.length === 1 ? '1 pessoa' : `${filtradas.length} pessoas`) : undefined}
        filterActive={!!q.trim()}
        emptyNew={{
          icon: 'users',
          title: 'Ninguém além de você',
          description: 'Cadastre uma pessoa com senha inicial, ou mande um convite pela aba ao lado para ela mesma criar a senha.',
          action: novaPessoa,
        }}
        emptyFiltered={{ title: 'Nenhuma pessoa encontrada', description: 'Nenhuma pessoa com esse nome ou e-mail.', onClear: () => setQ('') }}
      />

      <FormPessoa
        open={Boolean(form)}
        editing={form?.editing}
        profiles={profiles}
        onClose={() => setForm(null)}
        onSaved={() => { setForm(null); load(); }}
      />

      <ConfirmDialog
        open={Boolean(acao)}
        danger={acao?.tipo === 'inativar'}
        loading={agindo}
        title={acao?.tipo === 'inativar' ? 'Tirar o acesso' : 'Devolver o acesso'}
        message={
          acao?.tipo === 'inativar'
            ? `${varias ? 'Estas pessoas' : 'Esta pessoa'} para de entrar no sistema imediatamente. O cadastro fica, e o acesso pode ser devolvido depois — nada é apagado.`
            : `${varias ? 'Estas pessoas voltam' : 'Esta pessoa volta'} a entrar no sistema imediatamente, com o mesmo perfil de antes.`
        }
        confirmLabel={acao?.tipo === 'inativar' ? 'Tirar o acesso' : 'Devolver'}
        onClose={() => !agindo && setAcao(null)}
        onConfirm={confirmar}
      />
    </>
  );
}
