# Registro-Mestre da Memória Estrutural (RMME) — IA Studio (vertente Newnet)

```yaml
id: ia-studio.system-memory
type: system-memory
status: active
updated_at: 2026-12-28
# última atualização em 2026-12-28 (associação no ConnectChat, v0.13.77)
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
```

> Ponto de entrada obrigatório de todo trabalho. Aponta identidade, módulos,
> arquivos autoritativos, contratos, operação e registros ativos — **não**
> reproduz implementação. A fonte autoritativa é apontada, nunca copiada;
> divergência entre este índice, o código e o comportamento vira `drift` e não
> se resolve em silêncio. Versão em produção NÃO mora aqui: é `git tag` +
> [`CHANGELOG.md`](../../CHANGELOG.md) por tag.
> Uma mudança solicitada pelo usuário atualiza o contrato vigente e o código
> na mesma entrega. Orientações substituídas são retiradas das fontes ativas.

## Sistema

- **Propósito:** estrutura-base de automação empresarial, integrações, IA e
  comunicação, entregue como **instalação dedicada por cliente** (uma instância
  independente por vertente, não SaaS multi-tenant). A vertente atual é a
  **Newnet (ISP)**, que usa o **IXC** como ERP embarcado.
- **Limites:** a plataforma **nunca** é dona de dados de negócio; funcionalidade
  de negócio entra via **Providers, Tools e Templates**. Multi-tenancy, Console,
  billing, licensing e domínios por tenant são legado SaaS aposentado e **não
  podem ser reintroduzidos**. Regras completas em [`CLAUDE.md`](../../CLAUDE.md).
- **Baseline:** [`docs/architecture-baseline.md`](../architecture-baseline.md) —
  suficiência estrutural recuperada; Capability de conversão SaaS→dedicada
  **`accepted`**.
- **Blueprint:** não adotado; o Baseline recuperado atende ao sistema existente. Não há decisão de adoção aberta.

## Protocolo obrigatório de leitura (reancoragem)

No início de todo trabalho, e de novo após compactação/retomada, ler nesta ordem
(contrato `workflow.structural-documentation@1.0.0`):

1. regras do projeto — [`CLAUDE.md`](../../CLAUDE.md) e `COMO-INTERAGIR-COM-ROBSON.md`;
2. este RMME;
3. o `change-record` ativo correspondente em [`records/`](records/), se o trabalho já estiver em andamento;
4. o registro curto do módulo em `docs/architecture/modules/` (ver Mapa de módulos), seguido pelo README detalhado em `platform-api/src/modules/<slug>/README.md`;
5. contratos e invariantes relacionados ([`diretrizes-arquiteturais.md`](../diretrizes-arquiteturais.md));
6. consumidores e integrações relacionadas;
7. arquivos-fonte autoritativos, testes e docs de operação.

Leitura é **seletiva**: não ler o repositório inteiro por padrão; ampliar só ao
encontrar dependência, consumidor, contrato, alias ou lacuna. `git tag | sort -V | tail`
+ `git log --oneline -3` **antes** de falar de versão (regra de ouro recorrente).

## Mapa de módulos — `platform-api/src/modules/`

Monolito modular NestJS 10 + Fastify + Prisma, com workers BullMQ em processos
separados. Comunicação entre módulos por injeção de dependência + Event Bus;
providers só via Provider Registry; segredos só via Secrets Manager.

| ID | Responsabilidade | Documento autoritativo | Consumidores |
|---|---|---|---|
| `ia-studio.module.ai` | Assistentes/agentes, runner, RAG, revisão de conteúdo, análise de atendimento e o condutor ConnectChat (Nete) | [`modules/ai.md`](modules/ai.md) | automation; ISP; devtools; painel |
| `ia-studio.module.comm` | WhatsApp (Central Nivoo oficial + WAHA por QR), ConnectChat, e-mail, templates e atendimento | [`modules/comm.md`](modules/comm.md) | ai; automation; painel |
| `ia-studio.module.integration` | Provider Registry (`IProvider`), Secrets Manager, Storage Manager, Integration Manager e conexões | [`modules/integration.md`](modules/integration.md) | ai; comm; isp; automation; devtools |
| `ia-studio.module.isp` | Integração IXC: tools ISP, incidentes, configuração de O.S., projeções e relatório mensal de suporte | [`modules/isp.md`](modules/isp.md) | ai (Nete); painel |
| `ia-studio.module.automation` | Motor de fluxos/automação orientado a eventos | [`modules/automation.md`](modules/automation.md) | painel; módulos produtores de eventos |
| `ia-studio.module.system` | Versão/atualização, backup, restauração e operação local | [`modules/system.md`](modules/system.md) | painel; operador local |
| `ia-studio.module.developer` | Developer Center, API Keys e Public API versionada | [`modules/developer.md`](modules/developer.md) | painel; clientes externos autorizados |
| `ia-studio.module.core` | Identidade e governança locais: usuários, perfis (ACL), auth, convites, settings, flags e auditoria | [`modules/core.md`](modules/core.md) | todos |
| `ia-studio.module.dashboards` | Visão consolidada read-only por agregações | [`modules/dashboards.md`](modules/dashboards.md) | painel |
| `ia-studio.module.devtools` | Bancada de diagnóstico via Connections, providers, IA e tools | [`modules/devtools.md`](modules/devtools.md) | painel |

Painel: `platform-admin/` (React 19 + Vite + Tailwind) — superfície única da
aplicação dedicada (`App.jsx`, `pages/`, `components/`, `context/`, `hooks/`,
`services/`, `lib/`). Não há `platform-console/` (aposentado).

Os dez registros de módulo em `docs/architecture/modules/` são mapas curtos de
responsabilidade, dependências, consumidores e fontes. Os READMEs de cada módulo
continuam sendo a documentação detalhada dos contratos e operações.

## Arquivos-fonte autoritativos de entrada

| Caminho | Responsabilidade | Fonte autoritativa para |
|---|---|---|
| `platform-api/prisma/schema.prisma` | Modelo de dados | Fonte única da verdade do schema; `db push` no upgrade, sem `--accept-data-loss` |
| `CLAUDE.md` | Regra máxima do projeto | Princípios, proibições (SaaS), UX, ACL, templates HSM, governança |
| `docs/diretrizes-arquiteturais.md` | Diretrizes arquiteturais | Invariantes (Event Bus, broker, providers, secrets, camadas de API) |
| `platform-api/src/modules/ai/connectchat/connectchat-auto-responder.service.ts` + `connectchat-auto-responder-{cursor,reply}.service.ts`, `connectchat-response-format.ts` | Poll/orquestração, cursor, identificação pelo inbox existente, envio e formatação | Sem confirmação textual adicional |
| `platform-api/src/modules/ai/connectchat/connectchat-diagnosis.ts` | Diagnóstico determinístico da conduta | O que a Nete afirma/conduz a partir do estado |
| `platform-api/src/modules/ai/connectchat/connectchat-attendance-protocol.ts` | Identidade e princípios do atendimento | Saudação, grounding, interpretar-não-copiar |
| `platform-api/src/modules/ai/connectchat/connectchat-recent-history.ts` | Histórico recente literal/datado (OS+chamados) | Classificação de resolução e filtro de ruído/teste |
| `platform-api/src/modules/ai/connectchat/connectchat-support-context.service.ts` | Contexto verificado (contratos, acessos, incidentes, radacct) | Dados de suporte que alimentam o diagnóstico |
| `platform-api/src/modules/ai/connectchat/connectchat-link-history.ts` | Análise de flapping/instabilidade do login a partir das sessões `radacct` (janelas 24h/48h/7d) | Detecção de quedas/flapping registrada na OS (v0.12.68) |
| `platform-api/src/modules/integration/registry/providers/ixc.provider.ts` + `providers/ixc/` | Fachada `IProvider`; operações em classes de cliente, cobrança, conectividade, OS e tickets, mais transporte/helpers | Contrato IXC; `_http.ts` mantém URL/auth/resposta/redação e `_constants.ts` reúne operações/tabelas |
| `platform-api/src/modules/isp/isp-tools.ts` / `isp-projections.ts` | Tools ISP e projeções dos registros IXC | Campos expostos ao modelo; degradação graciosa |
| `platform-api/src/shared/events/README.md` | Contrato do Event Bus e nomes estáticos de eventos | Relação produtor→consumidor; `event-envelope.ts` e `event-bus.service.ts` seguem autoritativos |
| `platform-admin/src/pages/Conversas/Hub.jsx` | Hub unificado de Conversas (WhatsApp + ConnectChat) | Menu único `Conversas`; reusa as telas standalone de cada canal em modo embutido |
| `platform-admin/src/pages/Conversas/README.md` | Fronteiras das peças compartilhadas no painel | UI/API neutras ficam em Conversas; operação e transporte ficam nos canais |
| `platform-admin/src/pages/Conversas/TransferModal.jsx`, `atendimento/`, `platform-admin/src/services/attendance.js` | UI e serviço de atendimento compartilhado | Cadastro de equipes/filas/operadores e coleta do destino; cada canal executa sua própria transferência |
| `platform-admin/src/lib/contact-format.js` | Formatação neutra de contato | Telefone plausível, apresentação sem ID falso e iniciais para os dois canais |
| `platform-admin/src/pages/Conversas/components/AudioPlayer.jsx` | UI de áudio compartilhada | Player reutilizado pelo ConnectChat e pelas telas/composer do WhatsApp |
| `platform-admin/src/pages/ISP/AnaliseSuporte.jsx` + `SupportAnalysisHistory.jsx` + `support-analysis.export.js` + `support-analysis.markdown.js` | Tela de coleta/IA e histórico de execuções salvas | Barra de ano/mês/escopo/IA, progresso, retomada de falhas ou execuções sem atualização, exclusão e downloads Markdown/JSON v3/v4/v5 |
| `platform-api/src/modules/isp/support-analysis/support-analysis.service.ts` + `dto/` | Fila, coleta IXC, etapa IA, coleta financeira autorizada em lotes, checkpoints e persistência | Execução somente leitura, checkpoints por fonte/lote e orquestração |
| `platform-api/src/modules/isp/support-analysis/support-analysis.ai.ts` | Processamento e consolidação da IA por lotes com checkpoint de retomada | Relatório Markdown separado; nunca modifica o JSON nem recebe o quadro financeiro |
| `platform-api/src/modules/isp/support-analysis/support-analysis.reader.ts` + `support-analysis.financial-reader.ts` + `support-analysis.financial.ts` + `support-analysis.history.ts` + `support-analysis.helpers.ts` + `support-analysis.sanitizer.ts` + `support-analysis.constants.ts` | Leitura de O.S., histórico, catálogo, estrutura ID 2 e contratos/títulos financeiros com whitelist | Evidências, cobertura, gatilhos financeiros e campos originais do JSON v5 |
| `platform-admin/src/components/ds/form.jsx` | Converte a API legada `<option>` no Select compartilhado | Parser de opções, incluindo fragments e grupos |
| `docs/capabilities/ixc-monthly-support-report.md` + `ixc-monthly-support-report-data-dictionary.md` + `docs/examples/isp-support-analysis-v5.example.json` | Escopo, filtros, cobertura, schema, limites e exemplo atuais; v3 documenta execuções antigas | Contrato e documentação vigente da coleta |
| `platform-api/src/modules/ai/providers/llm.interface.ts` + `llm-provider.service.ts` | Contrato LLM e encaminhamento do esforço escolhido | Parâmetros provider-agnostic usados pelos consumidores |
| `platform-api/src/modules/integration/registry/providers/codex-cli.service.ts` | Execução isolada do Codex CLI e catálogo por conexão | Flags de modelo/esforço, modelos visíveis e mensagens seguras por categoria de falha |
| `platform-admin/src/pages/Integracoes/AiConnectionDefaults.jsx` + `Integracoes/ConexaoEditar.jsx` | Configuração dos padrões não secretos de modelo/esforço da conexão | Preferências persistidas da conexão, substituíveis em uma análise mensal |
| `platform-admin/src/pages/Conversas/AiViewModal.jsx` | Modal "O que a Nete fez nesta conversa" | Visão da IA reusada nos dois canais (botão no cabeçalho) |
| `platform-admin/src/pages/ConnectChat/Conversas.jsx` + `MessageAttachment.jsx` + `conversation.helpers.js` | Estado e operações da tela do ConnectChat; apresentação de anexos; helpers puros de mensagens | Transporte e tipos de mídia continuam no serviço/página do canal |
| `platform-admin/src/components/Layout/Layout.jsx` + `Layout/navigation.js` | Casca do painel e navegação declarativa | AppShell, menu filtrado por permissão, rotas sem moldura e breadcrumbs |
| `platform-admin/src/pages/Automacao/FluxoCanvas.jsx` + `Automacao/canvas/` | Orquestração do editor visual; nó, trilho e transformação do grafo em módulos próprios | Catálogo de nós e estado do editor compartilhados com a vista em lista |
| `platform-admin/src/pages/Automacao/FluxoEditor.jsx` + `Automacao/editor/NodePaletteModal.jsx` + `editor/flow-graph.js` | Editor em lista, modal de catálogo e conversão/normalização do grafo | Contrato comum `{ nodes, edges }` preservado entre as duas vistas |
| `platform-admin/src/pages/ISP/IncidenteEditor.jsx` + `ISP/incident/AfetadosTab.jsx` | Dados/formulário principal e aba independente de afetados/disparo | Operações e permissões do módulo ISP |
| `platform-admin/src/pages/ISP/AberturaChamado.jsx` + `ISP/AberturaChamado/` | Carregamento/salvamento e seis componentes, um por configuração independente | Cada cartão mantém seu endpoint e sua ação de salvar |
| `platform-api/src/modules/ai/connectchat/ai-conversation-view.controller.ts` | `GET /ai/conversations/{connectchat|whatsapp}/:id` | Projeção read-only do `AiTechnicalCase` por conversa (sem permissão nova — reusa a leitura de cada canal) |
| `platform-api/src/modules/comm/connectchat/connectchat-attendance.service.ts` | Atendimento do ConnectChat espelhando o WhatsApp | Regras de assumir/liberar/transferir/encerrar/reabrir sobre `comm_connectchat_attendance` e `comm_connectchat_attendance_events` (tabelas aditivas) |
| `platform-api/src/modules/comm/whatsapp/whatsapp-data-normalizer.service.ts` | Normalização de dados no boot (correção da raiz, não fallback em leitura) | Apaga `contact_name` igual ao `display_name` do business; resolve LID→telefone retroativamente via `listWahaLidMappings` |
| `platform-api/src/modules/comm/whatsapp/whatsapp-history-wipe.service.ts` | Limpeza do histórico WhatsApp (execução única) | Flag `system.wipe_whatsapp_history_v0_13_7` em settings garante idempotência |
| `platform-api/src/modules/system/version.service.ts` | Resolução da versão instalada e tags disponíveis | Busca tags remotas, resolve tags múltiplas no `HEAD`, aplica filtro de linha e ancestralidade |
| `platform-admin/src/theme/liquid-glass.css` | **Design system único** (`--su-*`) — cores dark, Liquid Glass, imagem de fundo, tokens de texto (sólidos AA) e superfícies (scrim calibrado) | Única fonte de tokens de cor. Mudanças de contraste/legibilidade vivem aqui, nunca hardcoded |
| `platform-admin/src/ui/ui.css` | Tokens estruturais do Studio UI — espaço, raio, tipografia, z-index, duração, utilitários `.su-surface-*` | Única fonte de tokens estruturais |
| `platform-admin/src/index.css` | Classes semânticas globais (`.btn-*`, `.input`, `.select`, `.sidebar-*`, `.table-*`, `.badge-*`, `.ap-glass*`) consumindo apenas `--su-*` | Nenhum token próprio; só consome o design system único |
| `scripts/contrast-check.mjs` | Verificador WCAG AA dos tokens de texto `--su-*` × superfícies, incluindo pior caso de Liquid Glass (surface translúcida sobre brilho ciano da imagem) | Falha com exit != 0 se qualquer texto comum ficar abaixo de 4.5:1 |

## Contratos, invariantes e disciplinas

- Diretrizes arquiteturais: [`docs/diretrizes-arquiteturais.md`](../diretrizes-arquiteturais.md).
- Fronteira de replicação (núcleo vs. vertical ISP/IXC): [`docs/base-replicavel.md`](../base-replicavel.md).
- Contrato vivo da integração IXC: [`platform-api/src/modules/isp/README.md`](../../platform-api/src/modules/isp/README.md).
- Contrato vivo de WhatsApp (Central Nivoo + WAHA): [`platform-api/src/modules/comm/README.md`](../../platform-api/src/modules/comm/README.md).
- Dívida técnica conhecida: [`docs/divida-tecnica.md`](../divida-tecnica.md).

## Operação, entrega e versionamento

- Runbook de deploy/versionamento: [`docs/deploy-e-versionamento.md`](../deploy-e-versionamento.md).
- Operação em produção (Newnet): [`docs/operations/newnet-production.md`](../operations/newnet-production.md).
- Scripts de ciclo de vida: [`scripts/`](../../scripts/) (`install*.sh`, `upgrade` via painel, `backup-full.sh`, `restore-backup.sh`, `provision-dedicated-schema.sh`, `migration/`).
- Release: entrada no [`CHANGELOG.md`](../../CHANGELOG.md) → commit → tag anotada `vX.Y.Z` → painel **Configurações > Atualização** aplica por tag. Cada app vive em `/opt/<app-id>` com PM2 `iastudio-<app-id>-api`/`-worker`.
- Contrato operacional canônico (`workflow.software-delivery-contract@1.0.0`): [`docs/operations/index.md`](../operations/index.md) — stack/versões, dados, saúde (`GET /health`), porta, instalação, atualização, rollback/roll-forward e backup/recuperação, apontando o runbook e os scripts.

## Registros ativos

| Record ID | Status | Escopo | Fonte autoritativa |
|---|---|---|---|
| `record.connectchat-audio` | `completed` | Gravação de áudio no compositor do ConnectChat, v0.13.75 | [`records/2026-12-28-connectchat-audio.md`](records/2026-12-28-connectchat-audio.md) |
| `record.connectchat-acoes-e-exportacao` | `completed` | Vínculo, PDF e ações de URL no atendimento, v0.13.70 | [`records/2026-12-28-connectchat-acoes-e-exportacao.md`](records/2026-12-28-connectchat-acoes-e-exportacao.md) |
| `record.atividade-e-botoes` | `completed` | Atividade, identificação e ações do ConnectChat, v0.13.73 | [`records/2026-12-28-atividade-e-botoes.md`](records/2026-12-28-atividade-e-botoes.md) |
| `record.frente-conversas-unificadas` | `active` | Frente de Conversas (chat unificado, Visão da IA, atendimento ConnectChat, resolução de LID, limpeza do histórico WhatsApp) — v0.12.74 a v0.13.9 | [`records/2026-12-11-frente-conversas-unificadas.md`](records/2026-12-11-frente-conversas-unificadas.md) |
| `record.agent-validation-nete` | `active` | Base de `workflow.agent-validation@1.0.0` para a Nete: scorecard + 3 cenários iniciais; próxima leva = rodadas reais | [`records/2026-12-11-agent-validation-nete.md`](records/2026-12-11-agent-validation-nete.md) |
| Frente WhatsApp (Central Nivoo + WAHA) | validação em host | Canal WhatsApp | [`platform-api/src/modules/comm/README.md`](../../platform-api/src/modules/comm/README.md) |

## Registros concluídos ou supersedidos

| Record ID | Status | Escopo | Fonte autoritativa |
|---|---|---|---|
| `record.cancelar-analise-suporte-ativa` | `completed` | Cancela/exclui execução presa no checkpoint e libera parâmetros para nova análise, v0.13.62 | [`records/2026-12-20-cancelar-analise-suporte-ativa.md`](records/2026-12-20-cancelar-analise-suporte-ativa.md) |
| `record.coleta-os-fechadas-financeiro-seletivo` | `completed` | O.S. status F fechadas no mês; histórico técnico 30 dias; financeiro aberto apenas para cancelamento/retirada; JSON v5, v0.13.63 | [`records/2026-12-20-coleta-os-fechadas-financeiro-seletivo.md`](records/2026-12-20-coleta-os-fechadas-financeiro-seletivo.md) |
| `record.remover-seletor-janela-historico-suporte` | `completed` | Remove o seletor desabilitado da barra; mantém 30 dias automáticos no coletor/JSON, v0.13.64 | [`records/2026-12-20-remover-seletor-janela-historico-suporte.md`](records/2026-12-20-remover-seletor-janela-historico-suporte.md) |
| `record.retoma-analise-suporte-sem-atualizacao` | `completed` | Oferece retomada após 10 minutos sem atualização e preserva coleta/financeiro já salvos, v0.13.65 | [`records/2026-12-22-retomar-analise-suporte-sem-atualizacao.md`](records/2026-12-22-retomar-analise-suporte-sem-atualizacao.md) |
| `record.lotes-financeiros-e-polling-leve-suporte` | `completed` | Agrupa consultas financeiras IXC em lotes de até 8 clientes e evita baixar a evidência completa em cada polling, v0.13.66 | [`records/2026-12-22-lotes-financeiros-e-polling-leve-suporte.md`](records/2026-12-22-lotes-financeiros-e-polling-leve-suporte.md) |
| `record.progresso-e-lotes-ia-suporte` | `completed` | Reduz chamadas de IA de 20 mil para 60 mil caracteres por lote, consolida oito resumos e persiste o lote em voo, v0.13.67 | [`records/2026-12-22-progresso-e-lotes-ia-suporte.md`](records/2026-12-22-progresso-e-lotes-ia-suporte.md) |
| `record.timeout-codex-cli-analise-suporte` | `completed` | Timeout encerra todo o grupo do Codex CLI e rejeita sem esperar pipes; checkpoint de suporte preservado, v0.13.68 | [`records/2026-12-22-timeout-codex-cli-analise-suporte.md`](records/2026-12-22-timeout-codex-cli-analise-suporte.md) |
| `record.identidade-modelo-esforco-ia` | `completed` | Seleção de modelo e esforço no cartão Identidade, persistida e aplicada pelo executor do agente, v0.13.69 | [`records/2026-12-22-identidade-modelo-esforco-ia.md`](records/2026-12-22-identidade-modelo-esforco-ia.md) |
| `record.barra-responsiva-analise-suporte` | `completed` | Reduz os campos de janela, conexão, modelo e esforço e mantém a ação na mesma linha em telas largas, v0.13.57 | [`records/2026-12-19-barra-responsiva-analise-suporte.md`](records/2026-12-19-barra-responsiva-analise-suporte.md) |
| `record.titulos-abertos-coleta-suporte-ixc` | `completed` | Filtra `fn_areceber` no IXC pela regra local de título em aberto e invalida checkpoints financeiros antigos, v0.13.61 | [`records/2026-12-19-titulos-abertos-coleta-suporte-ixc.md`](records/2026-12-19-titulos-abertos-coleta-suporte-ixc.md) |
| `record.precisao-progresso-financeiro-ixc` | `completed` | Exibe décimos percentuais na varredura financeira para mostrar avanços menores, v0.13.60 | [`records/2026-12-19-precisao-progresso-financeiro-ixc.md`](records/2026-12-19-precisao-progresso-financeiro-ixc.md) |
| `record.progresso-varredura-financeira-ixc` | `completed` | Percentual próprio, detalhe por página e leitura paralela de contratos/títulos IXC, v0.13.59 | [`records/2026-12-19-progresso-varredura-financeira-ixc.md`](records/2026-12-19-progresso-varredura-financeira-ixc.md) |
| `record.quadro-financeiro-coleta-ixc-v4` | `completed` | Consulta autorizada de contratos/títulos financeiros acionada por referências nas O.S. e separada da IA interna, v0.13.58 | [`records/2026-12-19-quadro-financeiro-coleta-ixc-v4.md`](records/2026-12-19-quadro-financeiro-coleta-ixc-v4.md) |
| `record.diagnostico-falhas-codex-cli` | `completed` | Expõe diagnóstico categorizado da falha Codex sem devolver stderr ou conteúdo da conta, v0.13.56 | [`records/2026-12-19-diagnostico-falhas-codex-cli.md`](records/2026-12-19-diagnostico-falhas-codex-cli.md) |
| `record.checkpoint-jsonb-ixc` | `completed` | Remove U+0000 das chaves de checkpoint persistidas em JSONB, corrigindo erro PostgreSQL 22P05, v0.13.55 | [`records/2026-12-19-checkpoint-jsonb-ixc.md`](records/2026-12-19-checkpoint-jsonb-ixc.md) |
| `record.hotfix-badge-analise-suporte` | `completed` | Corrige `Badge` usado sem import na tela de falha da Análise de suporte, v0.13.54 | [`records/2026-12-19-hotfix-badge-analise-suporte.md`](records/2026-12-19-hotfix-badge-analise-suporte.md) |
| `record.auditoria-limpeza` | `completed` | Faxina, remoção confirmada, organização documental e revisão estrutural concluídas em v0.13.29–v0.13.37 | [`records/2026-12-13-auditoria-limpeza.md`](records/2026-12-13-auditoria-limpeza.md) e [`../faxina/etapa-0-inventario-2026-12-14.md`](../faxina/etapa-0-inventario-2026-12-14.md) |
| `record.controles-ia-suporte-json-preservado` | `completed` | Restaura a barra de conexão/modelo/esforço e o Markdown da IA; coleta e JSON v3 permanecem inalterados | [`records/2026-12-18-controles-ia-suporte-json-preservado.md`](records/2026-12-18-controles-ia-suporte-json-preservado.md) |
| `record.selecao-janela-esforco-suporte` | `completed` | Janela histórica 30/60/90 e seletor de esforço funcionando; removidas opções de esforço não renderizadas e dados mortos do leitor; JSON v3 mantém o contrato | [`records/2026-12-19-selecao-janela-esforco-analise-suporte.md`](records/2026-12-19-selecao-janela-esforco-analise-suporte.md) |
| `record.coleta-json-suporte-ixc-v3` | `completed` | Evidência IXC original, checkpoint, histórico todos os assuntos, estrutura ID 2 e contrato do JSON v3 | [`records/2026-12-18-coleta-json-suporte-ixc-v3.md`](records/2026-12-18-coleta-json-suporte-ixc-v3.md) |
| `record.analise-mensal-suporte-ixc` | `superseded` | Implementação anterior da análise IA; substituída pela coleta v3 e pela etapa IA separada documentada em v0.13.52 | [`records/2026-12-15-analise-mensal-suporte-ixc.md`](records/2026-12-15-analise-mensal-suporte-ixc.md) |
| `record.analise-suporte-tela-enxuta` | `superseded` | Tela anterior com exportação Markdown substituída pela superfície de coleta JSON v3 | [`records/2026-12-18-analise-suporte-tela-enxuta.md`](records/2026-12-18-analise-suporte-tela-enxuta.md) |
| `record.analise-suporte-progresso-e-exclusao` | `completed` | Exclusão auditada de análises concluídas/falhas, proteção das ativas e percentual aproximado no histórico | [`records/2026-12-18-analise-suporte-progresso-e-exclusao.md`](records/2026-12-18-analise-suporte-progresso-e-exclusao.md) |
| `record.waha-store-e-limpeza` | `completed` | Store NOWEB em sessões novas, recriação confirmada de sessões existentes e limpeza SQL por conexão | [`records/2026-12-15-waha-store-e-limpeza.md`](records/2026-12-15-waha-store-e-limpeza.md) |
| `record.git-hygiene-2026-12` | `completed` | Diagnóstico de 44 branches remotas + execução das 3 fases: 39 branches em tag apagadas, `main` avançada para `v0.13.10`, 6 órfãs apagadas | [`records/2026-12-11-git-hygiene.md`](records/2026-12-11-git-hygiene.md) |
| `record.enxugamento-handoff` | `completed` | `ESTADO-e-handoff.md` virou índice curto; narrativa pré-RMME preservada em `historico/2026-pre-rmme.md` | [`records/2026-12-11-enxugamento-handoff.md`](records/2026-12-11-enxugamento-handoff.md) |
| `record.contraste-dark-wcag-aa` | `superseded` | Revisão de contraste anterior, substituída pela remoção do Aquapark | [`records/2026-12-11-contraste-dark-wcag-aa.md`](records/2026-12-11-contraste-dark-wcag-aa.md) |
| `record.limpeza-aquapark-design-system` | `completed` | Sistema paralelo `--ap-*` removido; Studio UI / Liquid Glass é a fonte única de tokens | [`records/2026-12-11-limpeza-aquapark-design-system.md`](records/2026-12-11-limpeza-aquapark-design-system.md) |
| `record.adocao-studio-workflow` | `completed` | RMME, contrato operacional e READMEs de módulo adotados | [`records/2026-12-03-adocao-rmme.md`](records/2026-12-03-adocao-rmme.md) |

## Capabilities

| Capability | Estado | Fonte |
|---|---|---|
| `saas-to-dedicated-installation` | `accepted` | [`docs/capabilities/saas-to-dedicated-installation.md`](../capabilities/saas-to-dedicated-installation.md) |
| `nete-autonomous-technical-support` | `in-progress` | [`docs/capabilities/nete-autonomous-technical-support.md`](../capabilities/nete-autonomous-technical-support.md) |
| `ixc-ticket-analysis` | `in-progress` | [`docs/capabilities/ixc-ticket-analysis.md`](../capabilities/ixc-ticket-analysis.md) |
| `ixc-monthly-support-report` | `in-progress` | Implementação e builds concluídos; aguardando reconciliação em conexão IXC real, indisponível neste checkout. [`docs/capabilities/ixc-monthly-support-report.md`](../capabilities/ixc-monthly-support-report.md) |

Índice curto: [`docs/ESTADO-e-handoff.md`](../ESTADO-e-handoff.md) — aponta pro RMME, pros records, pro CHANGELOG e pro histórico; não é estado. A narrativa pré-RMME (2026-07 → 2026-12-05) foi preservada em [`docs/architecture/historico/2026-pre-rmme.md`](historico/2026-pre-rmme.md) — read-only, consultável.

## Lacunas e decisões abertas

- **WAHA NOWEB por conexão:** sessões novas já nascem com Store ligado. Uma sessão existente que aparece como Store desligado requer o fluxo confirmado do painel e novo QR; na instância atual, executar essa ação após aplicar a v0.13.38. A limpeza SQL documentada deve ser feita depois da sincronização completa se o objetivo for manter o histórico local vazio.
- **Rodadas dinâmicas de agent-validation da Nete** — base criada em `docs/agent-validation/` (scorecard + 5 cenários). Primeira rodada executada: cenário 03 em modo `regression` estático (`runs/2026-12-11-03-identificacao-primeiro-turno.md`, resultado pass). Próxima leva: rodada **dinâmica** (envio real em instância Newnet com inspeção da mensagem enviada). Cenário **03b** (identificação no primeiro turno no WhatsApp) continua lacuna: a regra determinística de prepend existe só no `sendReply` do ConnectChat; o caminho do WhatsApp depende de prompt. Antes do cenário 03b, portar a regra para o envio WhatsApp.
- **Architecture Blueprint:** não instanciado porque o sistema existente usa o Architecture Baseline recuperado. Não há decisão de adoção aberta; o estado fica registrado para evitar assumir um Blueprint inexistente.
- **Node não pinado** (`engines.node`/`.nvmrc` ausentes) — runtime do servidor não verificável pelo repo; registrado em [`docs/operations/index.md`](../operations/index.md).
