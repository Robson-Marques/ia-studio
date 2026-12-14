import React from 'react';
import { Button, Card, Field, Input } from '@/components/ds';

export default function ClosingTechnicianCard({
  encTecnico,
  setEncTecnico,
  canManage,
  savingEncTecnico,
  handleSaveEncTecnico,
}) {
  return (
    <Card>
      <div style={{ padding: 20 }} className="space-y-4">
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
            Técnico do encerramento
          </h2>
          <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: '4px 0 0' }}>
            Quando o cliente confirma que normalizou, o assistente finaliza a ordem de serviço. Informe o id do técnico
            do IXC que responde pela finalização. Deixe em branco para encerrar direto, sem passar por análise.
          </p>
        </div>

        <div style={{ maxWidth: 280 }}>
          <Field label="Id do técnico (IXC)">
            <Input
              value={encTecnico}
              disabled={!canManage}
              onChange={(e) => setEncTecnico(e.target.value)}
              placeholder="ex.: 4"
            />
          </Field>
        </div>

        {canManage && (
          <div className="flex justify-end">
            <Button variant="primary" icon="check" loading={savingEncTecnico} onClick={handleSaveEncTecnico}>
              {savingEncTecnico ? 'Salvando…' : 'Salvar técnico'}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
