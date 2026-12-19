---
record_id: record.checkpoint-jsonb-ixc
type: change-record
status: completed
created_at: 2026-12-19
updated_at: 2026-12-19
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
---

# Persistência segura do checkpoint IXC em JSONB

## Objetivo

Permitir salvar e retomar a coleta por assunto sem falha do PostgreSQL `22P05`.

## Causa e correção

- As listas `subject_keys` e `processed_subject_keys` persistidas no checkpoint
  eram montadas com o separador U+0000. O PostgreSQL não aceita esse caractere
  em valores JSONB e recusava o `UPDATE`.
- As chaves persistidas agora usam prefixo de tamanho, mantendo conexão e
  assunto distintos sem caracteres inválidos. Separadores NUL que restam no
  service são usados apenas em mapas locais e não são persistidos.
- O schema e a exportação externa JSON v3 não mudaram.

## Verificação e entrega

- Build NestJS (`nest build`): passou.
- `git diff --check`: passou.
- Testes automatizados e consulta IXC real: não executados.
- Entrega: commit, tag anotada e release `v0.13.55`.
