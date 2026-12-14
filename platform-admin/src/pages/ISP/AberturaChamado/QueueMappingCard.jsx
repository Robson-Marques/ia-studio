import React from 'react';
import { Button, Card, Field, FormGrid, Select } from '@/components/ds';

export default function QueueMappingCard({
  queues,
  filaSuporte,
  filaFinanceiro,
  setFilaSuporte,
  setFilaFinanceiro,
  canManage,
  savingFilas,
  handleSaveFilas,
}) {
  return (
    <Card>
      <div style={{ padding: 20 }} className="space-y-4">
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
            Para onde encaminhar a conversa
          </h2>
          <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: '4px 0 0' }}>
            A fila que recebe a conversa quando o assistente termina o atendimento. Crie ou renomeie as filas em
            WhatsApp → Equipes e Filas.
          </p>
        </div>

        <FormGrid columns={2}>
          <Field label="Chamados técnicos (Suporte)">
            <Select value={filaSuporte} disabled={!canManage} onChange={(e) => setFilaSuporte(e.target.value)}>
              <option value="">— não encaminhar —</option>
              {queues.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Bloqueio e 2ª via (Financeiro)">
            <Select value={filaFinanceiro} disabled={!canManage} onChange={(e) => setFilaFinanceiro(e.target.value)}>
              <option value="">— não encaminhar —</option>
              {queues.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name}
                </option>
              ))}
            </Select>
          </Field>
        </FormGrid>

        {!queues.length && (
          <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: 0 }}>
            Nenhuma fila cadastrada. Crie as filas em WhatsApp → Equipes e Filas e volte aqui para escolher.
          </p>
        )}

        {canManage && (
          <div className="flex justify-end">
            <Button variant="primary" icon="check" loading={savingFilas} onClick={handleSaveFilas}>
              {savingFilas ? 'Salvando…' : 'Salvar filas'}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
