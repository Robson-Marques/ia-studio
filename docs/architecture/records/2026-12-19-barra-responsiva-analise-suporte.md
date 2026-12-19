---
record_id: record.barra-responsiva-analise-suporte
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

# Barra responsiva da análise de suporte

## Objetivo

Deixar os seletores mais compactos e manter o botão de análise na mesma linha
em telas largas, inclusive no escopo de um assunto.

## Decisões e comportamento

- A barra usa Flexbox com larguras-base proporcionais. A janela histórica, a
  conexão de IA, o modelo e o esforço têm larguras preferidas menores; os
  campos podem encolher para acomodar o botão.
- O botão fica alinhado ao fundo dos controles. Em telas mais estreitas, os
  campos quebram de linha sem forçar rolagem horizontal.
- A mudança é somente visual: estado, valores enviados, coleta IXC, JSON v3 e
  conteúdo das análises salvas não foram alterados.

## Arquivos e dependências

- `platform-admin/src/pages/ISP/AnaliseSuporte.jsx` define o layout da barra.
- `docs/architecture/modules/isp.md` descreve o comportamento responsivo da
  superfície operacional.

## Verificação e entrega

- Build de produção do painel (`node node_modules/vite/bin/vite.js build`): passou.
- `git diff --check`: passou.
- Smoke test visual em navegador: não executado.
- Entrega: commit, tag anotada e release `v0.13.57`.
