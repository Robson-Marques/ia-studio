import React, { useEffect, useState } from 'react';
import { Button, Checkbox, Field, Input, Modal, Select, useToast } from '@/components/ds';
import { createMcpServer } from '../../../services/ai';
import { MCP_TRANSPORTS } from '../ia.constants';

// Modal curto pra cadastrar servidor MCP novo (nome, transporte, endpoint,
// ativar-imediatamente). Form reflexivo intencionalmente — sem TextArea.
export default function McpServerModal({ open, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', transport: 'HTTP', endpoint: '', is_active: false });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setForm({ name: '', transport: 'HTTP', endpoint: '', is_active: false });
  }, [open]);

  const patch = (p) => setForm((prev) => ({ ...prev, ...p }));

  async function handleSave() {
    if (!form.name.trim()) { toast.error('Informe o nome.'); return; }
    setSaving(true);
    try {
      await createMcpServer({
        name: form.name.trim(),
        transport: form.transport,
        endpoint: form.endpoint.trim() || undefined,
        is_active: form.is_active,
      });
      toast.success('Servidor MCP cadastrado.');
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={saving ? undefined : onClose}
      title="Novo servidor MCP"
      maxWidth={520}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button variant="primary" onClick={handleSave} loading={saving}>
            {saving ? 'Cadastrando…' : 'Cadastrar'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Nome">
          <Input
            value={form.name}
            onChange={(e) => patch({ name: e.target.value })}
            placeholder="Ex.: MCP de documentos"
          />
        </Field>
        <Field label="Transporte">
          <Select value={form.transport} onChange={(e) => patch({ transport: e.target.value })}>
            {MCP_TRANSPORTS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
        </Field>
        <Field label="Endpoint" hint="URL (HTTP/SSE) ou comando (STDIO).">
          <Input
            value={form.endpoint}
            onChange={(e) => patch({ endpoint: e.target.value })}
            placeholder="https://mcp.exemplo.com"
          />
        </Field>
        <Checkbox
          id="mcp-is-active"
          label="Ativar imediatamente"
          checked={form.is_active}
          onChange={(e) => patch({ is_active: e.target.checked })}
        />
      </div>
    </Modal>
  );
}
