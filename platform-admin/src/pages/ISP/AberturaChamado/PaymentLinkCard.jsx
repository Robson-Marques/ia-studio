import React from 'react';
import { Button, Card, Field, FormGrid, Input, Select } from '@/components/ds';

export default function PaymentLinkCard({
  pagTtl,
  setPagTtl,
  pagBaseUrl,
  setPagBaseUrl,
  canManage,
  savingPag,
  handleSavePag,
}) {
  return (
    <Card>
      <div style={{ padding: 20 }} className="space-y-4">
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
            Link de pagamento
          </h2>
          <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: '4px 0 0' }}>
            O assistente gera um link temporário com a 2ª via para o cliente pagar sem login. Escolha por quanto tempo o
            link vale e informe o endereço público do sistema, que é onde a página de pagamento abre.
          </p>
        </div>

        <FormGrid columns={2}>
          <Field label="Validade do link">
            <Select value={String(pagTtl)} disabled={!canManage} onChange={(e) => setPagTtl(Number(e.target.value))}>
              <option value="1">1 hora</option>
              <option value="6">6 horas</option>
              <option value="24">24 horas</option>
              <option value="48">48 horas</option>
            </Select>
          </Field>
          <Field label="Endereço público do sistema">
            <Input
              value={pagBaseUrl}
              disabled={!canManage}
              placeholder="https://seu-dominio.com.br"
              onChange={(e) => setPagBaseUrl(e.target.value)}
            />
          </Field>
        </FormGrid>

        {!pagBaseUrl && (
          <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: 0 }}>
            Sem o endereço público o assistente não consegue gerar o link — ele avisa e manda a linha digitável direto.
          </p>
        )}

        {canManage && (
          <div className="flex justify-end">
            <Button variant="primary" icon="check" loading={savingPag} onClick={handleSavePag}>
              {savingPag ? 'Salvando…' : 'Salvar link'}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
