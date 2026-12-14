import React from 'react';
import { Button, Card, EmptyState, Field, FormRow, Input, Radio, Select } from '@/components/ds';

export default function OsTicketMappingCard({
  setores,
  assuntos,
  pairs,
  semRecursos,
  canManage,
  removePair,
  updatePair,
  setDefault,
  addPair,
  saving,
  handleSavePairs,
}) {
  return (
    <Card>
      <div style={{ padding: 20 }} className="space-y-4">
        <div>
          <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0, color: 'hsl(var(--foreground))' }}>
            Departamento e assunto do chamado
          </h2>
          <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: '4px 0 0' }}>
            O chamado nasce do par <strong>departamento + assunto</strong>. O assunto precisa ter um processo de O.S.
            vinculado no ERP. Marque qual par o assistente usa por padrão no suporte. O departamento é o do atendimento
            (Suporte / Financeiro) — se você configurou antes da atualização, escolha de novo aqui.
          </p>
        </div>

        {semRecursos ? (
          <EmptyState
            icon="settings"
            title="Nenhum departamento ou assunto encontrado"
            description="Verifique se existe uma conexão de provedor ativa. Os departamentos e assuntos são lidos do próprio ERP."
          />
        ) : (
          <>
            {pairs.length === 0 && (
              <p style={{ fontSize: 12, color: 'hsl(var(--muted-foreground))', margin: 0 }}>
                Nenhum par configurado. Adicione ao menos um e marque como padrão.
              </p>
            )}

            <div className="space-y-2">
              {pairs.map((p, i) => (
                <div
                  key={i}
                  style={{ border: '1px solid hsl(var(--border))', borderRadius: 8, padding: 12 }}
                  className="space-y-3"
                >
                  {/* Linha 1: os dois campos do par + remover. */}
                  {/* `FormRow` do DS (v1.2.49) no lugar do `flex items-end`:
                          o alinhamento pela base fazia a lixeira precisar de um
                          `marginBottom: 1` cravado à mão para parecer no lugar —
                          sinal clássico de que o arranjo estava errado, não o
                          botão. Agora a ação cai na linha dos controles sozinha. */}
                  <FormRow
                    action={
                      canManage ? (
                        <Button
                          variant="ghost"
                          icon="trash"
                          aria-label="Remover este par"
                          onClick={() => removePair(i)}
                        />
                      ) : null
                    }
                  >
                    <Field grow label="Departamento">
                      {setores.length > 0 ? (
                        <Select
                          value={p.setor_id}
                          disabled={!canManage}
                          onChange={(e) => updatePair(i, 'setor_id', e.target.value)}
                        >
                          <option value="">Selecione…</option>
                          {setores.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        // Nenhum departamento descoberto: cai no id manual.
                        <Input
                          value={p.setor_id}
                          disabled={!canManage}
                          placeholder="Id do departamento no ERP"
                          onChange={(e) => updatePair(i, 'setor_id', e.target.value)}
                        />
                      )}
                    </Field>
                    <Field grow label="Assunto">
                      <Select
                        value={p.assunto_id}
                        disabled={!canManage}
                        onChange={(e) => updatePair(i, 'assunto_id', e.target.value)}
                      >
                        <option value="">Selecione…</option>
                        {assuntos.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </FormRow>

                  {/* Linha 2: a escolha do par padrão. Ganhou linha própria
                          porque é uma decisão SOBRE o par inteiro, não um terceiro
                          campo dele — encaixada no fim da linha dos selects ela
                          ficava sem rótulo de cabeçalho como os vizinhos, num
                          baseline diferente e disputando espaço com a lixeira.
                          Escolha única → círculo (regra do DS v1.2.15). */}
                  <Radio
                    name="os-par-padrao"
                    label="Usar este par como padrão do suporte"
                    checked={!!p.is_default}
                    disabled={!canManage}
                    onChange={() => setDefault(i)}
                  />
                </div>
              ))}
            </div>

            {canManage && (
              <div className="flex items-center justify-between gap-3">
                <Button variant="secondary" icon="plus" onClick={addPair}>
                  Adicionar par
                </Button>
                <Button variant="primary" icon="check" loading={saving} onClick={handleSavePairs}>
                  {saving ? 'Salvando…' : 'Salvar pares'}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
