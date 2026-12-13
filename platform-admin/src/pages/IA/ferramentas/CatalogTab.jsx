import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, ListScreen, useToast } from '@/components/ds';
import { listTools } from '../../../services/ai';
import { usePermissions } from '../../../hooks/usePermissions';
import { PAGE_SUBTITLE, PAGE_TITLE } from './constants';

// Catálogo de habilidades — lista todas as tools conhecidas (builtin +
// importadas de MCP). Clicar numa (em modo técnico) navega pro editor.
export default function CatalogTab({ seg, title = PAGE_TITLE, subtitle = PAGE_SUBTITLE }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [technicalMode, setTechnicalMode] = useState(false);
  const canWrite = can('ai.tools.write');

  async function load() {
    setLoading(true);
    try {
      const { items: list } = await listTools();
      setItems(list);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const columns = [
    {
      key: 'name',
      header: 'Nome',
      render: (t) => (
        <div>
          <div style={{ fontWeight: 500, color: 'hsl(var(--foreground))' }}>{t.name}</div>
          {t.description && (
            <div style={{ fontSize: 11, color: 'hsl(var(--muted-foreground))', maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {t.description}
            </div>
          )}
        </div>
      ),
    },
    ...(technicalMode ? [{
      key: 'key',
      header: 'Identificador técnico',
      render: (t) => (
        <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>{t.key}</span>
      ),
    }] : []),
    { key: 'category', header: 'Categoria', render: (t) => t.category || '—' },
    {
      key: 'origin',
      header: 'Origem',
      render: (t) => t.builtin
        ? <Badge tone="info">Da plataforma</Badge>
        : <Badge tone="warning">Personalizada</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (t) => t.is_active === false
        ? <Badge tone="neutral">Desligada</Badge>
        : <Badge tone="success">Ativa</Badge>,
    },
    {
      key: 'requires_approval',
      header: 'Aprovação',
      render: (t) => t.requires_approval
        ? <Badge tone="warning">Exige</Badge>
        : <span style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))' }}>não</span>,
    },
  ];

  return (
    <ListScreen
      title={title}
      subtitle={subtitle}
      {...seg}
      primaryAction={canWrite && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon="settings" onClick={() => setTechnicalMode((v) => !v)}>
            {technicalMode ? 'Fechar opções técnicas' : 'Opções técnicas'}
          </Button>
          {technicalMode && (
            <Button variant="primary" icon="plus" onClick={() => navigate('/ia/ferramentas/tool/nova')}>
              Criar ferramenta técnica
            </Button>
          )}
        </div>
      )}
      loading={loading}
      columns={columns}
      rows={items}
      getRowId={(t) => t.id || t.key}
      onRowClick={canWrite && technicalMode ? (t) => navigate(`/ia/ferramentas/tool/${t.id}/editar`, { state: { tool: t } }) : undefined}
      getRowLabel={(t) => t.builtin ? `Ajustes de ${t.name}` : `Editar ${t.name}`}
      emptyNew={{
        icon: 'settings',
        title: 'Nenhuma habilidade',
        description: 'As habilidades da plataforma já vêm instaladas — sincronize um servidor MCP para importar outras.',
      }}
    />
  );
}
