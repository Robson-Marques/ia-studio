# ESTADO DO TRABALHO — índice curto

> **O estado canônico do sistema vive em
> [`docs/architecture/index.md`](architecture/index.md) (RMME) e nos
> [`docs/architecture/records/`](architecture/records/).** O histórico por tag
> está em [`CHANGELOG.md`](../CHANGELOG.md). Este arquivo não é mais a fonte do
> estado — é só um ponteiro curto para quem retoma o trabalho.
>
> Antes de qualquer trabalho novo, ler nesta ordem (protocolo canônico do
> `workflow.structural-documentation@1.0.0`, registrado no RMME):
>
> 1. [`CLAUDE.md`](../CLAUDE.md) e [`COMO-INTERAGIR-COM-ROBSON.md`](../COMO-INTERAGIR-COM-ROBSON.md) — regras do projeto e do dono;
> 2. [`docs/architecture/index.md`](architecture/index.md) — RMME (identidade, módulos, arquivos autoritativos, contratos, operação, registros ativos, lacunas);
> 3. O registro ativo correspondente em [`docs/architecture/records/`](architecture/records/), se o trabalho já estiver em andamento;
> 4. O registro do módulo em `docs/architecture/modules/<slug>.md`, seguido pelo README detalhado em `platform-api/src/modules/<slug>/README.md`;
> 5. Contratos e invariantes em [`docs/diretrizes-arquiteturais.md`](diretrizes-arquiteturais.md);
> 6. O glossário da Nete ([`docs/glossario-nete.md`](glossario-nete.md)) quando tocar na Nete ou na vertical ISP;
> 7. Arquivos-fonte autoritativos, testes e docs de operação.

## Onde encontrar cada coisa

| O que | Onde |
|---|---|
| Identidade, mapa de módulos, arquivos autoritativos, contratos, lacunas | [`docs/architecture/index.md`](architecture/index.md) (RMME) |
| Registros curtos dos dez módulos e suas fontes | [`docs/architecture/modules/`](architecture/modules/) |
| Operação (instalação, atualização, backup, saúde, porta, rollback) | [`docs/operations/index.md`](operations/index.md) + [`docs/deploy-e-versionamento.md`](deploy-e-versionamento.md) |
| Histórico por versão (uma entrada por tag) | [`CHANGELOG.md`](../CHANGELOG.md) |
| Registros de mudança ativos e concluídos | [`docs/architecture/records/`](architecture/records/) |
| Capabilities | [`docs/capabilities/`](capabilities/) (hoje: `saas-to-dedicated-installation` `accepted`; `nete-autonomous-technical-support`, `ixc-ticket-analysis` e `ixc-monthly-support-report` `in-progress`) |
| Diretrizes arquiteturais | [`docs/diretrizes-arquiteturais.md`](diretrizes-arquiteturais.md) |
| Fronteira entre a referência Newnet e novas vertentes | [`docs/base-replicavel.md`](base-replicavel.md) |
| Contrato vivo da integração IXC | [`platform-api/src/modules/isp/README.md`](../platform-api/src/modules/isp/README.md) |
| Contrato vivo de WhatsApp (Central Nivoo + WAHA) | [`platform-api/src/modules/comm/README.md`](../platform-api/src/modules/comm/README.md) |
| Glossário da Nete (RAG; alimentado a cada mudança da Nete/ISP) | [`docs/glossario-nete.md`](glossario-nete.md) |
| Dívida técnica conhecida | [`docs/divida-tecnica.md`](divida-tecnica.md) |
| Validação comportamental da Nete | [`docs/agent-validation/`](agent-validation/) |
| Resultado da faxina estrutural e inventário de abertura | [`docs/faxina/etapa-0-inventario-2026-12-14.md`](faxina/etapa-0-inventario-2026-12-14.md); execução concluída em [`record.auditoria-limpeza`](architecture/records/2026-12-13-auditoria-limpeza.md); relatórios antigos em [`docs/faxina/historico/`](faxina/historico/) |
| Narrativa histórica pré-RMME (2026-07 a 2026-12-05) | [`docs/architecture/historico/2026-pre-rmme.md`](architecture/historico/2026-pre-rmme.md) |

## Regra de ouro — versionamento

- Tags são imutáveis. Nunca editar entrada de CHANGELOG de uma versão já tagueada: trabalho novo entra em versão nova.
- Antes de numerar/entregar uma versão nova: `git tag --sort=-creatordate | head` + `git log --oneline -3`; bumpar a partir da última tag real.
- Produção aplica por **tag** no painel **Configurações > Atualização**; a branch de trabalho local do assistente NÃO é a produção.

## O que este arquivo não é

- Não é o estado do sistema: o estado está no RMME.
- Não é o histórico por versão: isso está no CHANGELOG.
- Não é um registro de mudança em andamento: para isso, ver `docs/architecture/records/`.

A narrativa pré-RMME (2026-07 → 2026-12-05) foi preservada em
[`docs/architecture/historico/2026-pre-rmme.md`](architecture/historico/2026-pre-rmme.md)
para consulta de contexto de decisões — não é mais editada. O índice dos arquivos
arquivados está em [`docs/architecture/historico/README.md`](architecture/historico/README.md). Este índice aqui
sim é mantido vivo: quando uma fonte canônica mudar de lugar, atualizar a
tabela acima.
