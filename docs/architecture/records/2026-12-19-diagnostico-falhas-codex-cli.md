---
record_id: record.diagnostico-falhas-codex-cli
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

# Diagnóstico seguro de falhas do Codex CLI

## Objetivo

Substituir a mensagem genérica “Codex CLI não concluiu a execução” por uma
orientação útil quando o executor conseguir reconhecer a causa da falha, sem
expor prompts, conteúdo de atendimento ou dados da sessão Codex.

## Decisões e comportamento

- O executor examina o evento JSON de falha e `stderr` em conjunto: a mensagem
  do evento pode ser genérica e a causa detalhada pode estar no canal de erro.
- Categorias reconhecidas: limite de uso/cota, autenticação, modelo indisponível,
  opção de modelo/esforço recusada, limite de contexto, timeout, falha de rede e
  indisponibilidade temporária do serviço.
- A mensagem original não é devolvida ao usuário nem registrada em log. Quando
  não há correspondência, a mensagem informa o código de saída, diz que a
  coleta IXC foi preservada e pede o erro visível para investigação adicional.
- Uma análise salva continua usando a coleta IXC e os lotes de IA já persistidos
  pelo mecanismo de checkpoint; o lote que falhou pode precisar ser executado
  novamente ao continuar.

## Arquivos e dependências

- `platform-api/src/modules/integration/registry/providers/codex-cli.service.ts`
  executa e classifica a falha do processo Codex.
- `platform-api/src/modules/integration/README.md` e
  `docs/architecture/modules/integration.md` descrevem a fronteira de segurança
  e o comportamento de diagnóstico.
- Não altera schema, contrato do JSON v3, coleta IXC nem seleção de conexão,
  modelo ou esforço.

## Verificação e entrega

- Build de produção da API (`node node_modules/@nestjs/cli/bin/nest.js build`): passou.
- `git diff --check`: passou.
- Testes automatizados e chamadas reais Codex/IXC: não executados.
- Entrega: commit, tag anotada e release `v0.13.56`.
