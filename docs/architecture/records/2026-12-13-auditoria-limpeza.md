---
status: active
contract: workflow.cleanup-audit@1.0.0
opened: 2026-12-13
---

# Auditoria — jornada de limpeza (pós v0.13.28)

> Record aberto por pedido explícito do Robson em 13/12/2026 17:27, após o fix v0.13.28 da tela "Configurações da IA" (que era tela-piloto fora do DS, com cards brancos sem Liquid Glass). Falha de curadoria minha: a violação estava no código desde a introdução, mas nenhum sweep anterior apontou. Este record abre a frente de **limpeza + alinhamento de documentação** como passo zero antes de qualquer refactor.

## Objetivo

Levantar, mapear e priorizar tudo que viola o CLAUDE.md, está morto, está gordo demais, ou quebra o workflow — sem atacar nada ainda. A ordem de ataque é decidida pelo Robson na próxima iteração, respeitando a regra "1 frente por vez, checkpoint, sem pilhar".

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
- `docs/base-doc-e-portes-aquapark.md` — backlog de porte do Aquapark; pode ter itens já feitos
- `docs/faxina/auditoria-geral-2026-11-16.md` (391 linhas) — auditoria anterior, de novembro; comparar com achados atuais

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

### v0.13.31 — Split por tool do `isp-tools.ts` (897 linhas; PRÓXIMA)

Decisão deliberada de NÃO fazer na v0.13.30: o arquivo tem 16 tools, cada uma com schema + handler + 5 helpers privados + 13 serviços injetados via constructor. Refactor desse porte sem poder testar cada tool individualmente introduz bugs sutis (`this` perdido, deps não injetadas, ordem de registration). Em validação, qualquer break trava teste manual da Nete.

Plano: criar `modules/isp/tools/_deps.ts` (interface `IspToolDeps`) + um arquivo por tool em `modules/isp/tools/<key>.tool.ts`. Cada arquivo exporta `function register<Nome>(deps: IspToolDeps): void`. O `IspTools.onModuleInit()` vira só uma sequência de 16 chamadas `register<Nome>(deps)`.

Alinhar com `docs/glossario-nete.md` na mesma release (regra do CLAUDE.md: toda mudança na Nete/ISP alimenta o glossário).

### v0.13.32+ — Top 5 páginas gordas restantes (PRÓXIMA)

Não entraram na v0.13.30 pelo mesmo motivo do isp-tools: refactor grande sem teste individual arrisca quebrar tela por tela. Candidatos, em ordem de densidade de componentes inline:

- `pages/Usuarios.jsx` (577 linhas, 4 componentes inline)
- `pages/WhatsApp/ChatWindow.jsx` (508 linhas, 3 componentes inline)
- `pages/WhatsApp/Numeros.jsx` (597 linhas — nasceu assim; a v0.13.30 já começou o padrão com a pasta `numeros/`)
- `pages/IA/Ferramentas.jsx` (426 linhas)
- `pages/WhatsApp/Templates.jsx` (413 linhas)

Uma por release se o Robson preferir conferir uma a uma, ou tudo numa release única se autorizar explícito.

### v0.13.33+ — Backend monstros (ADIADOS, próprios records)

- `modules/integration/registry/providers/ixc.provider.ts` (1314 linhas) — provider do ERP, contratos HTTP sensíveis. Record próprio.
- `modules/ai/connectchat/connectchat-auto-responder.service.ts` (1100 linhas) — já tem DT-006 no `divida-tecnica.md` descrevendo os métodos específicos a remover (máquina de estado inerte pós-v0.12.42).

## Pendências que NÃO são limpeza mas estão abertas

- **WAHA/LID**: sessão da Newnet foi parada, apagada e recriada com `noweb.store.enabled=true` + `fullSync=true` em 13/12/2026 — mas o celular do 0800 não está com o Robson hoje. Aguarda ele escanear o QR no dia 14/12 e rodar `pm2 restart 31` para que a varredura retroativa confirme os 10 LIDs sendo resolvidos. O painel de diagnóstico (entregue na v0.13.30) agora mostra o estado da resolução visível.

## Estado deste record

Aberto `active` em 13/12/2026. Fecha quando as frentes 1-6 acima estiverem aplicadas, OU quando o Robson declarar que a limpeza está onde ele quer (pode não ir até a 6 se o custo/benefício não compensar nos itens mais caros).
