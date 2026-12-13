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

## Ordem de ataque proposta (mais barato → mais caro; cada item é uma release)

Cada item vira **uma frente, uma release, com checkpoint do Robson** antes de passar pro próximo.

1. **v0.13.29 — Faxina de raiz e branches** (baixíssimo risco)
   - Apagar `fix_sendmessage.mjs`, `fix_sendmessage.ps1`, `.sync-probe.txt`
   - Apagar branches locais `fix-v0.12.40` e `studio-workflow-sobre-v68`
   - Atualizar `docs/ESTADO-e-handoff.md` com o estado pós-v0.13.28
   - Atualizar `docs/divida-tecnica.md` tirando o que já foi pago
   - **Esforço: 15 min. Risco: zero.**

2. **v0.13.30 — Desmembramento Console.jsx + AdministracaoInstalacao.jsx** (tem a maior densidade de componentes inline)
   - Console.jsx: 8 componentes → mover cada um pra `pages/Desenvolvedor/console/<Nome>.jsx`
   - AdministracaoInstalacao.jsx: 7 componentes → mover pra `pages/AdministracaoInstalacao/<Nome>.jsx`
   - Preservar 100% a API de página (import default continua funcionando igual)
   - **Esforço: 1-2h. Risco: baixo, mas visual tem que ser conferido.**

3. **v0.13.31 — Desmembramento das top 5 páginas gordas restantes**
   - Numeros.jsx (597), Usuarios.jsx (577), ChatWindow.jsx (508), Ferramentas.jsx (426), Templates.jsx (413)
   - Extrair componentes inline + helpers + constantes pra arquivos próprios
   - **Esforço: 3-4h. Risco: médio, muita área tocada; releases por página se o Robson preferir.**

4. **v0.13.32 — Backend: quebrar isp-tools.ts (897 linhas) em um arquivo por tool**
   - Cada tool da Nete (abrir chamado, consultar status, registrar nota, etc) vira seu próprio arquivo em `modules/isp/tools/<nome>.ts`
   - Alinhar com `docs/glossario-nete.md` (regra do CLAUDE.md: "toda vez que se programa algo na Nete/ISP, alimenta-se o glossário na MESMA mudança")
   - **Esforço: 2-3h. Risco: baixo (código testado, só muda organização).**

5. **v0.13.33 — Nome de contato no Hub (Conversas)**
   - Trocar `contact_name || phone` por `linked_customer_name || contact_name || phone` no `Hub.jsx`
   - Alinhar com a frente WAHA/LID (pode subir junto do painel de diagnóstico WAHA que ficou pendente da v0.13.28)
   - **Esforço: 30 min + o painel WAHA. Risco: baixo.**

6. **v0.13.34+ — Backend: ixc.provider.ts (1314) e connectchat-auto-responder (1100)**
   - São os monstros; exigem leitura cuidadosa; podem ser várias releases
   - **Esforço: 1+ dia por arquivo. Risco: alto, código crítico. Fazer POR ÚLTIMO, com testes em staging antes.**

## Pendências que NÃO são limpeza mas estão abertas

- **WAHA/LID**: sessão recriada com Store+fullSync ligados, aguardando o Robson escanear o QR do 0800 (amanhã, 14/12, não tem o celular hoje). Depois disso, confirmar que os 10 LIDs resolvem via `pm2 restart 31`.
- **v0.13.28 — diagnóstico WAHA no painel**: pausado quando o 0800 ficou offline; entra junto da v0.13.33.

## Estado deste record

Aberto `active` em 13/12/2026. Fecha quando as frentes 1-6 acima estiverem aplicadas, OU quando o Robson declarar que a limpeza está onde ele quer (pode não ir até a 6 se o custo/benefício não compensar nos itens mais caros).
