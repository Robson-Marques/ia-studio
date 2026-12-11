# Registro de mudança — Enxugamento de `docs/ESTADO-e-handoff.md`

```yaml
record_id: record.enxugamento-handoff
type: change-record
status: concluded
created_at: 2026-12-11
concluded_at: 2026-12-11
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.doctrine.documentation
rmme: docs/architecture/index.md
```

## Pedido

Frente C do plano Studio Workflow de 2026-12-11. O RMME (adotado em 2026-12-03)
já apontou `docs/ESTADO-e-handoff.md` como "histórico consultável, não estado
canônico", mas o arquivo continuou sendo escrito (eu adicionei um novo bloco
em 2026-12-05 como se fosse o estado). Essa duplicação com o RMME e com os
records vai acabar.

## Escopo (concluído)

- **Preservado:** conteúdo integral (913 linhas, 2026-07 a 2026-12-05) copiado
  para [`docs/architecture/historico/2026-pre-rmme.md`](../historico/2026-pre-rmme.md).
  Esse arquivo é read-only de fato (não é editado daqui pra frente); existe
  para consulta de contexto de decisões.
- **Enxugado:** `docs/ESTADO-e-handoff.md` reescrito como índice curto que
  aponta pro RMME, pros records, pro CHANGELOG, pro glossário da Nete, pros
  READMEs de módulo e pro próprio histórico preservado.
- **Protocolo de leitura** reafirmado no topo do índice, igual ao do RMME.

## Fora de escopo

- Retirar links do índice que apontam para fontes a enxugar depois (ex.:
  `docs/faxina/` — pode virar record no futuro).
- Mexer em `docs/architecture/historico/2026-pre-rmme.md` — preservado como
  está; é história, não estado.

## Arquivos tocados

- **Criados:** `docs/architecture/historico/2026-pre-rmme.md` (cópia integral
  do handoff anterior).
- **Reescritos:** `docs/ESTADO-e-handoff.md` (913 → ~45 linhas; índice curto).
- **Atualizado:** RMME ganha nova linha em "Registros ativos" referenciando
  este record como `concluded`; a Lacuna sobre o handoff deixa de existir.

## Decisões tomadas

- Narrativa pré-RMME não foi apagada — foi movida para um arquivo histórico
  nominal, porque decisões antigas (Capability SaaS→dedicada, adoção do
  Studio UX, portes do Aquapark, migração de identidade) têm valor para
  entender escolhas atuais.
- O `ESTADO-e-handoff.md` fica vivo como índice, não como estado. O estado
  mora no RMME; o histórico mora no CHANGELOG + records + `historico/`.

## Evidências

- `wc -l docs/architecture/historico/2026-pre-rmme.md` → 913 linhas (histórico
  preservado íntegro).
- `wc -l docs/ESTADO-e-handoff.md` → ~45 linhas (índice).
- Varredura de links do novo índice: todos apontam para arquivos existentes
  neste commit.

## Riscos, lacunas, rollback, próxima ação

- **Risco:** baixo (documental). Se um link do índice ficar quebrado, o
  consumidor cai no 404 do GitHub; nenhuma consequência operacional.
- **Rollback:** `git revert` do commit que criou este record restaura o
  arquivo antigo.
- **Próxima ação:** nenhuma — frente concluída.
