---
record_id: record.auditoria-limpeza
type: change-record
status: completed
created_at: 2026-12-13
updated_at: 2026-12-14
concluded_at: 2026-12-14
contract: workflow.cleanup-audit@1.0.0
opened: 2026-12-13
policy_refs:
  - ia-studio.system-cleanup@1.0.0
  - workflow.structural-documentation@1.0.0
rmme: docs/architecture/index.md
---

# Auditoria — jornada de limpeza (pós v0.13.28)

> Record aberto por pedido explícito do Robson em 13/12/2026 17:27, após o fix v0.13.28 da tela "Configurações da IA" (que era tela-piloto fora do DS, com cards brancos sem Liquid Glass). Falha de curadoria minha: a violação estava no código desde a introdução, mas nenhum sweep anterior apontou. Este record abre a frente de **limpeza + alinhamento de documentação** como passo zero antes de qualquer refactor.

## Objetivo

Registrar o inventário inicial, executar as frentes aprovadas e concluir a revisão de cada candidato por responsabilidade. As contagens das tabelas de achados são o inventário de abertura; a seção final registra o estado após as extrações.

O inventário de abertura e as evidências de reachability ficam em [Etapa 0 — pente-fino estrutural](../../faxina/etapa-0-inventario-2026-12-14.md). A seção 7 desse documento foi atualizada com o resultado final, sem apagar as evidências históricas das etapas anteriores.

## Achados

### A) Arquivos JSX/JS gordos (platform-admin) — candidatos a desmembramento

Regra do CLAUDE.md: _"Um arquivo responde UMA pergunta (regra de coesão do Aquapark)."_ Arquivos abaixo acumulam página + componentes auxiliares + helpers + constantes no mesmo módulo.

| Linhas | Arquivo | O que indica |
|---:|---|---|
| 787 | `pages/Automacao/FluxoCanvas.jsx` | Página + 3 componentes inline; esperado por ser canvas react-flow, mas candidato |
| 639 | `pages/ISP/IncidenteEditor.jsx` | Editor completo numa página só |
| 597 | `pages/WhatsApp/Numeros.jsx` | Página + modais + formulários inline |
| 577 | `pages/Usuarios.jsx` | Página + 4 componentes inline |
| 571 | `pages/ISP/AberturaChamado.jsx` | Form complexo numa página só |
| 562 | `pages/Automacao/FluxoEditor.jsx` | Editor numa página só |
| 552 | `pages/ConnectChat/Conversas.jsx` | Conversas + composer + sidebar numa página só |
| 508 | `pages/WhatsApp/ChatWindow.jsx` | Janela + 3 componentes inline |
| 426 | `pages/IA/Ferramentas.jsx` | Lista + form inline |
| 413 | `pages/WhatsApp/Templates.jsx` | Lista + modal inline |
| 409 | `pages/Desenvolvedor/Console.jsx` | **8 componentes inline** no mesmo arquivo |
| 387 | `components/Layout/Layout.jsx` | Layout + mapas BREADCRUMBS + nav tree numa constante longa; pode extrair o nav tree |

**Top 5 "componentes inline"** (quebra direta da regra de coesão):
- Console.jsx — 8 componentes definidos no mesmo arquivo
- AdministracaoInstalacao.jsx — 7 componentes inline
- Usuarios.jsx — 4 componentes inline
- ChatWindow.jsx, FluxoCanvas.jsx — 3 componentes inline cada

### B) Arquivos TypeScript monstro (platform-api)

| Linhas | Arquivo | O que indica |
|---:|---|---|
| 1314 | `modules/integration/registry/providers/ixc.provider.ts` | Provider inteiro num arquivo; contratos + chamadas HTTP + helpers |
| 1100 | `modules/ai/connectchat/connectchat-auto-responder.service.ts` | Service grande demais; candidato a quebrar por responsabilidade |
| 897 | `modules/isp/isp-tools.ts` | Todas as tools da Nete num arquivo; cada tool poderia ser um arquivo |
| 760 | `modules/ai/connectchat/technical-case.service.ts` | Service de caso técnico |
| 673 | `modules/integration/connections/connections.service.ts` | Service de conexões |
| 593 | `modules/comm/whatsapp/whatsapp-chats.repository.ts` | Repository de chats |
| 518 | `modules/integration/registry/providers/codex-cli.service.ts` | Service grande |
| 503 | `modules/comm/whatsapp/whatsapp-templates.service.ts` | Service de templates |
| 499 | `modules/comm/whatsapp/whatsapp-inbox.service.ts` | Service de inbox |

### C) Lixo na raiz do repositório (scripts ad-hoc, probes)

- `fix_sendmessage.mjs` — script ad-hoc de correção pontual
- `fix_sendmessage.ps1` — mesma coisa em PowerShell
- `.sync-probe.txt` — arquivo de 17 bytes, provavelmente teste de sync

Todos de novembro, não referenciados por nada no build. Apagar.

### D) Branches locais órfãs

Remoto só tem `main`. Local tem:
- `fix-v0.12.40` — branch antiga, remote tracking também existe mas remoto já apagou
- `studio-workflow-sobre-v68` — branch da migração shadcn/animate-ui; conteúdo já consolidado em `main` via tags v0.13.17+

Ambas são seguras pra apagar localmente.

### E) `platform-admin/src/pages/IA/configuracoes-ia.css` — ELIMINADO em v0.13.28

Era CSS órfão com cores hardcoded (`#fff`, `#514be0`, `#62718b`, `#182337`) violando a regra "nunca cravar cor fixa no código — usar tokens". Serviu de exemplo do padrão de problema que outras telas podem ter.

### F) `platform-admin/src/pages/Conversas/Hub.jsx` linha 91 — nome de contato não aterra no cliente vinculado

```js
name: c.contact_name || formatPhoneOrId(c.phone) || 'não identificado'
```

Prioriza `contact_name` (pushName do WhatsApp — "adelsonramos", "jhon"), ignora `linked_customer_name` (nome real vindo do IXC). Já está em `search` (linha 99), basta promover a preferência. Pode ser feito junto da frente WAHA/LID.

### G) Documentação

Arquivos vivos checados:
- `docs/divida-tecnica.md` (151 linhas) — precisa ser conferido contra o que foi resolvido em v0.13.17–v0.13.28
- `docs/ESTADO-e-handoff.md` — precisa ganhar seção pós-v0.13.28 e abrir esta frente
- `docs/architecture/historico/base-doc-e-portes-aquapark-2026-07-10.md` — backlog antigo de porte do Aquapark, preservado no histórico
- `docs/faxina/historico/auditoria-geral-2026-11-16.md` — auditoria anterior, de novembro, preservada no histórico

## Execução

### v0.13.29 — Faxina de raiz e branches (CONCLUÍDO)

- Apagados `fix_sendmessage.mjs`, `fix_sendmessage.ps1`, `.sync-probe.txt` da raiz.
- Branches locais órfãs apagadas: `fix-v0.12.40` e `studio-workflow-sobre-v68`.
- RMME ganhou linha dessa frente na tabela de registros ativos.
- `docs/divida-tecnica.md` atualizado: DT-007 novo apontando pra este record, entrada v0.13.28 em Resolvidos.

### v0.13.30 — Pacote consolidado pedido pelo Robson (CONCLUÍDO)

Robson pediu "quero tudo dentro da release única". Entregue nesta release:

- **Desmembramento Console.jsx** (409 → 60 linhas na página + 6 arquivos em `pages/Desenvolvedor/console/`): `_shared.jsx` (Resposta, CampoConexao, Bancada, useRun), `AbaOperacao.jsx`, `AbaSql.jsx`, `AbaHttp.jsx`, `AbaIa.jsx`, `AbaFerramenta.jsx`.
- **Desmembramento AdministracaoInstalacao.jsx** (296 → 25 linhas na página + 4 arquivos em `pages/administracao-instalacao/`): `_helpers.js` (statusTone, isTemporaryRestartError, isSnapshotOperation, bytes), `_components.jsx` (Metric, Log, UpgradeLog, OperationLog, History), `Atualizacao.jsx`, `Backups.jsx`.
- **Hub.jsx — nome real do cliente ganha prioridade** sobre o pushName do WhatsApp: `linked_customer_name || contact_name || formatPhoneOrId(phone) || 'não identificado'`. "adelsonramos" (pushName) só aparece se não houver vínculo com cliente no IXC.
- **Painel de diagnóstico WAHA no painel**: backend com 2 endpoints (`GET /comm/whatsapp/connections/:id/lid-diagnostics` + `POST /comm/whatsapp/connections/:id/resolve-lids`) via `WhatsappDiagnosticsController`, `WhatsappDataNormalizerService` ganhou métodos públicos `diagnoseConnection` e `resolveConnectionNow`. Frontend: `LidDiagnosticsPanel` embutido no modal "QR Code" da página WhatsApp > Números (visível quando o número está conectado) — mostra badge do Store (verde/vermelho), contagem de chats ainda com LID, botão "Resolver agora" com feedback por toast. Banner vermelho explicativo quando Store está desligado.
- **`isp-tools.ts` — primeira extração parcial**: helper `asString` movido pra `modules/isp/tools/_helpers.ts`. Split por-tool fica como v0.13.31 dedicada (ver abaixo).
- Documentação viva: `comm/README.md` ganhou seção sobre o diagnóstico on-demand.

### v0.13.31 — Split de ISP tools, páginas e dead code (CONCLUÍDO)

- **`isp-tools.ts`** foi dividido em 16 registradores de tool, `_deps.ts` e `_helpers.ts`; a class principal ficou como composição do container. Os nomes e contratos das tools permaneceram iguais.
- **Páginas:** `Usuarios.jsx`, `ChatWindow.jsx` e `Ferramentas.jsx` tiveram componentes extraídos; `Templates.jsx` teve constantes extraídas.
- **`Numeros.jsx` permaneceu sem desmembramento.** O componente principal concentra os estados dos modais; a extração mecânica exigiria refactor de lógica. O `LidDiagnosticsPanel` de v0.13.30 segue em `pages/WhatsApp/numeros/`.
- **`connectchat-auto-responder.service.ts`** perdeu os métodos mortos listados em DT-006 e a dependência `technicalPlanner`. O diff da release removeu 449 linhas; o fluxo de consentimento/retomada restante em `poll()` não foi removido e precisa ser avaliado pelo seu uso antes de ser classificado como código morto.
- **`ixc.provider.ts` permaneceu inteiro.** A extração de transporte/helpers foi adiada para uma frente própria, preservando os limites de `this.baseUrl`, `this.assertOk()` e `this.logger`.
- A documentação viva foi alinhada nesta revisão. A divisão de `isp-tools` não alterou o contrato público das tools; o glossário da Nete não precisou de mudança semântica.

### v0.13.32 — Correção do atualizador + extrações de Numeros e IXC (CONCLUÍDA)

As tags `v0.13.28` a `v0.13.31` estão apontando para o mesmo commit. `git describe --exact-match` escolhe uma delas (neste caso, `v0.13.28`), então a tela continuava anunciando as três tags seguintes depois de concluir a atualização para `.31`. A correção busca tags antes da leitura e seleciona a maior tag semver válida que aponta para o `HEAD`.

Também foram concluídas as extrações dos três modais de `Numeros.jsx` para `pages/WhatsApp/numeros/` e a separação do transporte HTTP/helpers puros do `ixc.provider.ts` em `providers/ixc/`. A página e o provider mantêm a lógica de domínio; callbacks, redação de respostas IXC e diagnóstico LID foram preservados. No snapshot v0.13.31 do repositório, os arquivos passaram de 603 para 516 linhas (`Numeros.jsx`) e de 1314 para 1148 (`ixc.provider.ts`). O changelog registra que esses README/índices não foram incluídos no commit da v0.13.31 e os alinha nesta versão.

**Validação desta frente:** `git diff --check` e compilação TypeScript focada nos arquivos de versão e IXC passaram. O build completo da API ainda encontra tipos `ConnectchatAttendance` ausentes no Prisma Client gerado dos módulos ConnectChat, fora dos arquivos alterados; o build do painel não foi executado porque as dependências do `platform-admin` não estão disponíveis neste checkout. Não foram alterados schema ou payloads públicos.

### v0.13.33 — Etapa 1 da faxina estrutural (CONCLUÍDA)

- Removidos os nove wrappers locais de UI que não tinham importadores nem caminho de reachability desde `platform-admin/src/main.jsx`.
- Excluídos a cópia não canônica do inventário em `Claude outputs/` e o arquivo `.tgz` gerado, sem referência no repositório.
- O gate S3 inicialmente apontou imports da bancada ativa de desenvolvimento. A verificação foi ajustada para ignorar somente `pages/Desenvolvedor/Console.jsx` e `pages/Desenvolvedor/console/**`; os checks de `/console/` restantes e de `platform-console` continuam ativos.
- **Validação:** `nest build` da API passou; `vite build` do painel passou; `verify-dedicated-cut.sh --check`, `verify-operational-dedicated.sh`, `verify-console-retirement.sh` e `verify-instance-isolation.sh` passaram. O preview compilado do painel respondeu HTTP 200 no smoke local. `git diff --check` passou.
- Nenhuma rota, permissão, schema, payload público ou comportamento de produto foi alterado. A próxima etapa remove apenas símbolos exportados após nova busca por referências.

### v0.13.34 — Etapa 2 da faxina estrutural (CONCLUÍDA)

- Removidos 48 exports sem consumidores: `formatCurrency`, `formatLimit`, oito constantes/formatadores de IA, `categoryLabel`, `MESSAGING_LIMIT_LABEL`, dezesseis wrappers de IA, quatro wrappers de automação, cinco wrappers de ConnectChat, `listCodexModels`, `listDispatches`, dois DTOs, `guessKindByModel`, `ixcDateTime`, `getRequestActor`, `getRequestMeta`, `isEncrypted`, `maskSecret` e `PermissionKey`.
- A busca final cobriu o repositório todo fora de dependências e builds; cada ocorrência remanescente era a declaração antiga ou a linha de inventário que registra a decisão.
- Removidos também `IsArray` e `IsObject` dos imports de validação que ficaram sem uso. Mantidos `getPublicPayment`, os helpers de telefone referenciados pelo CLAUDE.md, `resolveButtonUrl`/contratos HSM e todas as rotas/API correspondentes.
- **Validação:** `nest build` da API e `vite build` do painel passaram; os quatro gates de migração passaram. O smoke do preview compilado confirmou HTTP 200 no HTML e no bundle; o smoke do utilitário de criptografia confirmou encrypt/decrypt após a limpeza dos exports. `git diff --check` passou.
- A remoção não alterou fluxo de produto, endpoints, schema ou payloads.

### v0.13.35 — Etapa 3 documental (CONCLUÍDA)

- Documentos supersedidos foram movidos para `docs/architecture/historico/`, `docs/faxina/historico/` e `docs/prompt-framework/historico/`, preservando o conteúdo e adicionando avisos de estado histórico. Nenhuma fonte histórica foi apagada nesta etapa.
- A narrativa `2026-pre-rmme.md` deixou de se apresentar como “LER PRIMEIRO”: o RMME é a fonte atual, os links foram corrigidos e o mapa de documentos obsoleto foi substituído por apontadores atuais.
- Os links do checkout STUDIO-WORKFLOW foram ajustados para a localização real sob `Documents/`; a especialidade local alinha-se à versão 3.0.0 do prompt-alignment. Um link para `AGENTS.md` inexistente foi removido.
- O README do ISP registra as diferenças de atendimento/handoff por canal e pendências verificadas. O contrato do Event Bus ganhou um README com produtores, consumidores e fontes de payload.
- O RMME, o índice de handoff, CLAUDE, inventário mais recente, dívida técnica e catálogo local foram atualizados para apontar para as fontes vigentes. Documentos antigos continuam consultáveis, sem competir com instruções ativas.
- **Validação:** links relativos resolvidos em 87 arquivos Markdown; `git diff --check` sem erros; builds de `platform-api` e `platform-admin` aprovados; gates S1, S2 operacional, S3 e S4 aprovados. Smoke do preview: `/` e `/conversas` responderam HTTP 200, assim como os 78 assets JS/CSS.

### v0.13.36 — Etapa 4: fronteira neutra de Conversas (CONCLUÍDA)

- Modal de transferência e cadastro de equipes/filas foram movidos para `platform-admin/src/pages/Conversas/`; `services/attendance.js` centraliza as consultas a pessoas, filas e equipes. Cada página de canal injeta sua operação de transferência.
- Player de áudio e formatação de contato foram movidos para helpers/componentes neutros, eliminando imports do ConnectChat para dentro da pasta WhatsApp.
- `comm.module.ts`, README do módulo, README do painel e RMME agora descrevem a fronteira: comunicação é o guarda-chuva; os canais mantêm seus serviços e operações específicas.
- Rotas legadas, endpoints, payloads e permissões foram preservados.
- **Validação:** links relativos resolvidos em 88 arquivos Markdown; `nest build` da API e `vite build` do painel passaram; gates S1, S2 operacional, S3 e S4 passaram. Smoke do preview: `/` e `/conversas` responderam HTTP 200, assim como os 80 assets JS/CSS; `git diff --check` passou.

### v0.13.37 — Revisão final por responsabilidade (CONCLUÍDA)

- **IXC:** `IxcProvider` ficou como fachada `IProvider` (1148 → 295 linhas após a extração de transporte/helpers já feita em v0.13.32). Cliente/acesso, cobrança, conectividade, OS, tickets e listagem agora têm classes próprias em `providers/ixc/`, com `ProviderContext` e token explícitos. Operações, filtros, redação, rotas e payloads permaneceram iguais.
- **ConnectChat:** a leitura rastreou o consentimento até `createAuthenticatedLinkRequest`/`completeAuthenticatedLinkRequest`, que validam conversa, identidade, referência IXC e prova da PWA. `poll()` mantém a verificação de vínculo e retomada; o fluxo não é código morto. Cursor, vínculo, envio e formatação foram movidos para serviços/helpers próprios. O helper `isRepeat` sem referências e o argumento `resumeReason` que não alterava o resultado foram removidos.
- **Painel:** `FluxoCanvas` (787 → 610) separa nó, trilho e conversão do grafo; `FluxoEditor` (562 → 443) separa paleta e conversões; `IncidenteEditor` (639 → 402) separa a aba Afetados; `AberturaChamado` (571 → 250) separa seis cartões por responsabilidade/endpoint; `ConnectChat/Conversas` (552 → 485) separa anexos e helpers de mensagens.
- **Retidos após revisão:** `Numeros.jsx` (516 linhas) fica como uma tela principal, sem componentes inline, conforme decisão do Robson; os três modais já estão separados desde v0.13.32. `Templates.jsx` tem uma função de página e não tem componentes inline; suas constantes já foram extraídas. O estado central das telas de fluxo/conversa continua junto do respectivo orquestrador.
- **Documentação:** README de AI, ISP e Conversas, RMME, dívida técnica, inventário e changelog agora descrevem os limites finais. DT-006 e DT-007 foram encerrados.
- **Documentação estrutural:** existem agora registros curtos para os dez módulos no caminho canônico `docs/architecture/modules/`; o RMME aponta para cada um e mantém os READMEs como fontes detalhadas.
- **Validação:** `nest build` direto da API e `vite build` do painel passaram. Os gates S1, S2 operacional, S3 e S4 passaram; a aprovação do S4 é estática e não incluiu ensaio de host com duas aplicações independentes, pois esta mudança não alterou o isolamento. Todos os links relativos resolvem nos 133 arquivos Markdown; `/` e `/conversas` responderam HTTP 200 no preview e os 80 assets JS/CSS também; `git diff --check` passou. Nenhum teste de comportamento foi solicitado nem executado.

## Pendências que NÃO são limpeza mas estão abertas

- **WAHA/LID (operação de produção):** validar o Store retroativo ainda exige escanear o QR no telefone do número e reiniciar o processo PM2 da instância. Essa ação externa não faz parte desta auditoria de código; o painel de diagnóstico da v0.13.30 mostra o estado da resolução.

## Estado deste record

Concluído em 14/12/2026 após a v0.13.37. Não restam candidatos estruturais ou documentais desta auditoria sem revisão, correção ou decisão registrada. A validação operacional de QR/PM2 permanece identificada separadamente como ação de produção, sem bloquear a conclusão da limpeza.
