import React from 'react';
import { Button, Checkbox, Field, Modal, Select } from '@/components/ds';

export default function AssistantBindingModal({
  modalNumber,
  binding,
  agents,
  agentId,
  onAgentChange,
  enabled,
  onEnabledChange,
  saving,
  onClose,
  onRemove,
  onSave,
}) {
  return (
    <Modal
      open={Boolean(modalNumber)}
      onClose={onClose}
      title={modalNumber ? `Assistente de ${modalNumber.name}` : 'Assistente do número'}
      maxWidth={520}
      footer={
        <div className="flex items-center gap-2" style={{ justifyContent: 'space-between', width: '100%' }}>
          <span>
            {modalNumber && binding && (
              <Button variant="ghost" icon="trash" disabled={saving} onClick={onRemove}>
                Desvincular
              </Button>
            )}
          </span>
          <span className="flex items-center gap-2">
            <Button variant="secondary" disabled={saving} onClick={onClose}>Cancelar</Button>
            <Button variant="primary" loading={saving} onClick={onSave}>Salvar</Button>
          </span>
        </div>
      }
    >
      <div className="space-y-4">
        <p style={{ fontSize: 13, color: 'hsl(var(--muted-foreground))', margin: 0 }}>
          Este assistente atende sozinho as mensagens deste número. O comportamento (responder
          automaticamente, tempo de espera, parágrafos) é configurado no próprio assistente, em IA → Assistentes → “Como conversa”.
        </p>
        <Field label="Assistente">
          <Select value={agentId} onChange={(event) => onAgentChange(event.target.value)}>
            <option value="">Escolha um assistente…</option>
            {agents.map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}
          </Select>
        </Field>
        <Checkbox
          id="bind-enabled"
          label="Atendimento automático ligado (desmarque para pausar sem desvincular)"
          checked={enabled}
          onChange={(event) => onEnabledChange(event.target.checked)}
        />
      </div>
    </Modal>
  );
}
