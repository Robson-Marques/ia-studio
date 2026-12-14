import React from 'react';
import { Button, Card, Field, FormGrid, Input, Select } from '@/components/ds';

export default function OnCallTeamCard({ plantao, setPlantao, teams, canManage, savingPlantao, handleSavePlantao }) {
  return (
    <Card>
      <div style={{ padding: 20 }} className="space-y-4">
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
            Quem é avisado de instabilidade na rede
          </h2>
          <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: '4px 0 0' }}>
            Quando o assistente identifica instabilidade na região de um cliente sem incidente cadastrado, ele avisa a
            equipe por WhatsApp e abre um rascunho de incidente. Recebem o aviso os membros desta equipe com telefone
            cadastrado e o aviso ligado (em WhatsApp → Equipes e Filas). O assistente nunca escolhe quem recebe — vem
            daqui.
          </p>
        </div>

        <FormGrid columns={2}>
          <Field label="Equipe responsável">
            <Select
              value={plantao.team_id}
              disabled={!canManage}
              onChange={(e) => setPlantao((p) => ({ ...p, team_id: e.target.value }))}
            >
              <option value="">— não avisar —</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Considerar instabilidade a partir de" hint="Porcentagem da região sem conexão.">
            <Select
              value={String(plantao.limiar_pct)}
              disabled={!canManage}
              onChange={(e) => setPlantao((p) => ({ ...p, limiar_pct: Number(e.target.value) }))}
            >
              {[20, 30, 40, 50, 60, 70].map((v) => (
                <option key={v} value={String(v)}>
                  {v}% da região
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Modelo de mensagem aprovado" hint="Nome do template aprovado na Meta.">
            <Input
              value={plantao.template}
              disabled={!canManage}
              placeholder="nome_do_template_aprovado"
              onChange={(e) => setPlantao((p) => ({ ...p, template: e.target.value }))}
            />
          </Field>
          <Field label="Intervalo mínimo entre avisos">
            <Select
              value={String(plantao.cooldown_min)}
              disabled={!canManage}
              onChange={(e) => setPlantao((p) => ({ ...p, cooldown_min: Number(e.target.value) }))}
            >
              <option value="0">Sem intervalo</option>
              <option value="30">30 minutos</option>
              <option value="60">1 hora</option>
              <option value="120">2 horas</option>
              <option value="240">4 horas</option>
            </Select>
          </Field>
        </FormGrid>

        {!plantao.template && (
          <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: 0 }}>
            Sem um modelo aprovado, o aviso fora da janela de 24h não sai pela Meta — a equipe recebe o alerta interno
            no sistema como reserva.
          </p>
        )}

        {canManage && (
          <div className="flex justify-end">
            <Button variant="primary" icon="check" loading={savingPlantao} onClick={handleSavePlantao}>
              {savingPlantao ? 'Salvando…' : 'Salvar plantão'}
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
