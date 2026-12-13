import React, { useEffect, useState } from 'react';
import { Badge, Button, EmptyState, ListScreen, Modal, useToast } from '@/components/ds';
import { getMcpServerTools, listMcpServers, syncMcpServer } from '../../../services/ai';
import { usePermissions } from '../../../hooks/usePermissions';
import { formatDateTime } from '../ia.constants';
import McpServerModal from './McpServerModal';
import { PAGE_SUBTITLE, PAGE_TITLE } from './constants';

// Conectores externos — lista de servidores MCP, sincronização e consulta de
// habilidades descobertas por cada um.
export default function McpTab({ seg, title = PAGE_TITLE, subtitle = PAGE_SUBTITLE }) {
  const toast = useToast();
  const { can } = usePermissions();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [syncing, setSyncing] = useState(null);
  const [syncingMany, setSyncingMany] = useState(false);
  const [toolsServer, setToolsServer] = useState(null);
  const [tools, setTools] = useState([]);
  const canWrite = can('ai.mcp.write');

  async function load() {
    setLoading(true);
    try {
      const { items: list } = await listMcpServers();
      setItems(list);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSync(server) {
    setSyncing(server.id);
    try {
      const res = await syncMcpServer(server.id);
      const count = res?.discovered_tools?.length ?? res?.tools?.length ?? res?.count;
      toast.success(count != null ? `Sincronizado — ${count} habilidade(s).` : 'Servidor sincronizado.');
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSyncing(null);
    }
  }

  // Sincroniza N servidores em sequência. É a ação que justifica seleção
  // múltipla aqui: mandar buscar habilidades novas em todos de uma vez.
  async function handleSyncMany(ids) {
    setSyncingMany(true);
    let ok = 0;
    const falhas = [];
    try {
      for (const serverId of ids) {
        try {
          await syncMcpServer(serverId);
          ok += 1;
        } catch (err) {
          falhas.push(items.find((s) => s.id === serverId)?.name || serverId);
        }
      }
      if (ok) toast.success(ok > 1 ? `${ok} servidores sincronizados.` : 'Servidor sincronizado.');
      // Erro por servidor não some em silêncio — diz QUAIS falharam.
      if (falhas.length) toast.error(`Falhou em: ${falhas.join(', ')}.`);
      load();
    } finally {
      setSyncingMany(false);
    }
  }

  async function openTools(server) {
    try {
      const { items: list } = await getMcpServerTools(server.id);
      setTools(list);
      setToolsServer(server);
    } catch (err) {
      toast.error(err.message);
    }
  }

  const columns = [
    { key: 'name', header: 'Nome', render: (s) => <span style={{ fontWeight: 500 }}>{s.name}</span> },
    { key: 'transport', header: 'Transporte', render: (s) => <Badge tone="neutral">{s.transport}</Badge> },
    {
      key: 'endpoint',
      header: 'Endpoint',
      render: (s) => (
        <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--muted-foreground))', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', display: 'inline-block', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
          {s.endpoint || '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (s) => s.is_active
        ? <Badge tone="success">Ativo</Badge>
        : <Badge tone="neutral">Inativo</Badge>,
    },
    { key: 'last_sync_at', header: 'Última sincronização', render: (s) => formatDateTime(s.last_sync_at) },
  ];

  return (
    <>
      <ListScreen
        title={title}
        subtitle={subtitle}
        {...seg}
        primaryAction={canWrite && (
          <Button variant="primary" icon="plus" onClick={() => setCreateOpen(true)}>
            Novo servidor
          </Button>
        )}
        loading={loading}
        columns={columns}
        rows={items}
        getRowId={(s) => s.id}
        onRowClick={(s) => openTools(s)}
        getRowLabel={(s) => `Ver habilidades de ${s.name}`}
        selectionMode="multiple"
        emptyNew={{
          icon: 'settings',
          title: 'Nenhum servidor MCP',
          description: 'Cadastre um servidor para importar habilidades externas.',
        }}
        bulkActions={canWrite ? (ids, clear) => (
          <>
            <Button
              variant="secondary"
              size="sm"
              icon="refresh"
              loading={syncingMany}
              title={ids.length > 1
                ? `Buscar habilidades novas nos ${ids.length} servidores`
                : 'Buscar habilidades novas neste servidor'}
              onClick={async () => { await handleSyncMany(ids); clear(); }}
            >
              {ids.length > 1 ? `Sincronizar ${ids.length}` : 'Sincronizar'}
            </Button>
            {ids.length === 1 && (
              <Button
                variant="secondary"
                size="sm"
                icon="search"
                title="Ver as habilidades que este servidor já trouxe"
                onClick={() => {
                  const server = items.find((s) => s.id === ids[0]);
                  if (server) openTools(server);
                }}
              >
                Ver habilidades
              </Button>
            )}
          </>
        ) : undefined}
      />

      <McpServerModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => { setCreateOpen(false); load(); }}
      />

      <Modal
        open={!!toolsServer}
        onClose={() => setToolsServer(null)}
        title={`Habilidades de ${toolsServer?.name ?? ''}`}
        maxWidth={640}
        footer={
          <>
            <Button variant="secondary" onClick={() => setToolsServer(null)}>Fechar</Button>
            {canWrite && toolsServer && (
              <Button
                variant="primary"
                icon="refresh"
                loading={syncing === toolsServer.id}
                onClick={async () => {
                  await handleSync(toolsServer);
                  try {
                    const { items: list } = await getMcpServerTools(toolsServer.id);
                    setTools(list);
                  } catch (err) { toast.error(err.message); }
                }}
              >
                {syncing === toolsServer.id ? 'Sincronizando…' : 'Sincronizar'}
              </Button>
            )}
          </>
        }
      >
        {!tools.length ? (
          <EmptyState
            icon="settings"
            title="Nenhuma habilidade descoberta"
            description="Sincronize o servidor para descobrir as habilidades disponíveis."
          />
        ) : (
          <div className="space-y-2">
            {tools.map((t, i) => (
              <div
                key={t.name || i}
                style={{ border: '1px solid hsl(var(--border))', borderRadius: 8, padding: 12 }}
              >
                <div style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 500, color: 'hsl(var(--foreground))' }}>
                  {t.name}
                </div>
                {t.description && (
                  <div style={{ fontSize: 11, marginTop: 4, color: 'hsl(var(--muted-foreground))' }}>
                    {t.description}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}
