import React from 'react';
import { Button, Card, Field, Select } from '@/components/ds';

export default function BoletoLimitCard({ boletoMax, setBoletoMax, canManage, savingBoleto, handleSaveBoleto }) {
  return (
    <Card>
      <div style={{ padding: 20 }} className="space-y-4">
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
            Quantos boletos por mensagem
          </h2>
          <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: '4px 0 0' }}>
            Quantos boletos em aberto o assistente manda de uma vez. Ele mostra sempre os vencidos primeiro; se houver
            mais, avisa e oferece enviar o restante.
          </p>
        </div>

        <div style={{ maxWidth: 280 }}>
          <Field label="Máximo por mensagem">
            <Select
              value={String(boletoMax)}
              disabled={!canManage}
              onChange={(e) => setBoletoMax(Number(e.target.value))}
            >
              <option value="1">1 boleto</option>
              <option value="2">2 boletos</option>
              <option value="3">3 boletos</option>
              <option value="5">5 boletos</option>
              <option value="10">10 boletos</option>
              <option value="0">Todos os em aberto</option>
            </Select>
          </Field>
        </div>

        {canManage && (
          <div className="flex justify-end">
            <Button variant="primary" icon="check" loading={savingBoleto} onClick={handleSaveBoleto}>
              {savingBoleto ? 'Salvando…' : 'Salvar limite'}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
