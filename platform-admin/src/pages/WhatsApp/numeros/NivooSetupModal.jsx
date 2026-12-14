import React from 'react';
import { Button, Field, Input, Modal } from '@/components/ds';

export default function NivooSetupModal({
  open,
  onClose,
  setup,
  saving,
  installationId,
  onInstallationIdChange,
  origin,
  onOriginChange,
  keyValue,
  onKeyChange,
  onSave,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Configuração da Central Nivoo"
      maxWidth={560}
      footer={
        <div className="flex items-center gap-2" style={{ justifyContent: 'flex-end', width: '100%' }}>
          <Button variant="secondary" disabled={saving} onClick={onClose}>Cancelar</Button>
          <Button variant="primary" loading={saving} onClick={onSave}>Salvar e validar</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p style={{ fontSize: 13, color: 'hsl(var(--muted-foreground))', margin: 0 }}>
          Esta etapa apenas identifica o IA Studio perante a Central. Depois de validada, o botão
          “Conectar número” abre diretamente a autenticação da Meta na Central Nivoo.
        </p>
        <Field label="Identificador da instalação" required hint="O mesmo installation_id cadastrado em Plataforma → Consumidores integradores na Central.">
          <Input
            value={installationId}
            onChange={(event) => onInstallationIdChange(event.target.value)}
            name="nivoo-installation-id"
            autoComplete="off"
          />
        </Field>
        <Field label="Origem HTTPS do painel" required hint="Somente a origem exata, sem caminho. Ex.: https://painel.exemplo.com.br">
          <Input
            type="url"
            value={origin}
            onChange={(event) => onOriginChange(event.target.value)}
            name="nivoo-consumer-origin"
            autoComplete="url"
          />
        </Field>
        <Field
          label="Chave interna do consumidor"
          required={!setup.configured}
          hint={setup.configured ? 'Deixe em branco para manter a chave já cifrada no cofre.' : 'A chave fica cifrada no cofre e não volta para o navegador.'}
        >
          <Input
            type="password"
            value={keyValue}
            onChange={(event) => onKeyChange(event.target.value)}
            name="nivoo-internal-key"
            autoComplete="new-password"
          />
        </Field>
        {setup.configured && setup.last_health_ok === false && setup.status_detail && (
          <p style={{ fontSize: 12, color: 'hsl(var(--destructive))', margin: 0 }}>{setup.status_detail}</p>
        )}
      </div>
    </Modal>
  );
}
