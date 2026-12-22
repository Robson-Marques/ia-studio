---
record_id: record.retoma-analise-suporte-sem-atualizacao
type: change-record
status: completed
created_at: 2026-12-22
updated_at: 2026-12-22
contract: workflow.system-change-base@2.1.0
policy_refs:
  - workflow.structural-documentation@1.0.0
  - workflow.software-delivery-contract@1.0.0
rmme: docs/architecture/index.md
module: docs/architecture/modules/isp.md
capability: docs/capabilities/ixc-monthly-support-report.md
---

# Retomar análise de suporte sem atualização

## Contexto e falha

Uma execução de 20/12/2026 seguia como `RUNNING` em 75,8% mais de 46 horas
depois de criada. O detalhe salvo apontava para a leitura financeira do cliente
13/32. A barra bloqueava mês, escopo e ação porque toda execução `RUNNING` era
tratada como ativa; a API só permitia retomar relatórios `FAILED`. Assim, se o
worker parasse sem atualizar a linha, o relatório permanecia preso e não havia
como reutilizar a coleta financeira já persistida.

## Decisão e comportamento

- Usar `updated_at` persistido como sinal de atividade. Uma execução `QUEUED` ou
  `RUNNING` sem atualização por 10 minutos aparece como “Sem atualização” e
  libera a ação “Retomar análise”.
- A API usa uma atualização condicional por status e `updated_at` para impedir
  que uma execução que voltou a progredir seja retomada em paralelo.
- A retomada preserva a evidência, os clientes financeiros completos, as
  configurações de IA e o checkpoint compatível; volta a enfileirar a mesma
  análise. O cliente pendente pode ser consultado novamente.
- Execução recente continua bloqueando os parâmetros. Execução falha mantém a
  continuação existente. A lixeira continua significando cancelamento e
  exclusão permanente da coleta salva.
- Não altera o schema, JSON v5, filtros do IXC nem o conteúdo financeiro.

## Fontes autoritativas

- `platform-api/src/modules/isp/support-analysis/support-analysis.service.ts`:
  valida inatividade, preserva dados e recoloca o trabalho na fila.
- `platform-api/src/modules/isp/support-analysis/support-analysis.repository.ts`:
  compara `updated_at` e status na transição.
- `platform-admin/src/pages/ISP/AnaliseSuporte.jsx`: oferece retomada da análise
  parada e mostra o motivo.
- `platform-admin/src/pages/ISP/SupportAnalysisHistory.jsx`: distingue análise
  sem atualização no histórico.

## Verificação e entrega

- Build de produção da API NestJS: aprovado.
- Build de produção do painel Vite: aprovado.
- `git diff --check`: aprovado.
- Testes automatizados e consulta real ao IXC não executados.
- Release v0.13.65: commit, tag anotada e push conforme o fluxo de versão.
