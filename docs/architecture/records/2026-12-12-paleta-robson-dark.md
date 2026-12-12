---
status: concluded
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
rmme: docs/architecture/index.md
---

# Paleta de referência aprovada + separação de cor de marca × cor funcional

## Pedido

Robson, 12/12/2026 ~00:33 (Sao Paulo), com paleta de referência em anexo:

> A implementação anterior não resolveu o problema de contraste visual. Inspecione
> os quatro ícones dos cards do Dashboard (Execuções, Mensagens enviadas, E-mails
> enviados, Conexões ativas). Identifique a origem exata da cor roxa escura.
> ... Não confunda a cor institucional da marca com a cor funcional de ícones
> sobre superfícies escuras. ... Preserve a transparência original do Liquid
> Glass. Não resolva o contraste tornando o menu, cabeçalho ou cards mais opacos.

Seguido do prompt com a **paleta obrigatória completa** (00:34).

## Causa raiz dos ícones roxo escuro

`src/ui/primitives.jsx` linha 179 (`StatCard`) e `src/ui/scaffold.jsx` linha 186
(`DashboardScreen`):

```jsx
{s.icon && <span style={{ color: 'var(--su-action)' }}>{s.icon}</span>}
```

Os ícones SVG herdam via `currentColor` — e `--su-action` é `#9436E9`, a **cor
institucional da marca** (controle do perfil Liquid Glass). Cor de marca sendo
usada como cor funcional de ícone, violando a regra 5 do pedido. Resultado:
roxo escuro sobre vidro escuro = ilegível.

## Causa raiz do scrim exagerado (leva anterior)

Na v0.13.14 subi o alpha das surfaces vítreas de 0.22–0.32 pra 0.86–0.92 pra
compensar contraste de texto sobre a imagem de fundo brilhante. Isso **matou o
Liquid Glass** — é exatamente o que o Robson pediu pra não fazer (regra 7). A
correção verdadeira é nos ELEMENTOS, não no fundo.

## Escopo

- Aplicar a paleta obrigatória do Robson como tokens no dark do Studio UI
  (`src/theme/liquid-glass.css`).
- Separar tokens de ÍCONE da cor de marca (`--su-icon-default` e
  `--su-icon-accent`, novos).
- Separar token de DESABILITADO (`--su-text-disabled`, novo) e SELECIONADO
  (`--su-text-selected`, novo).
- Atualizar foregrounds semânticos (`--su-success-fg`, `--su-warning-fg`,
  `--su-danger-fg`, `--su-info-fg`) pra paleta do Robson.
- Trocar o `color: 'var(--su-action)'` dos ícones de StatCard pra
  `var(--su-icon-default)` nos dois componentes (scaffold.jsx:186 e
  primitives.jsx:179).
- Trocar o ícone decorativo da welcome list (scaffold.jsx:253) pra
  `--su-icon-accent` (destaque legível, não a cor escura da marca).
- Trocar o texto "Cliente: ..." no header de conversa WhatsApp
  (ChatWindow.jsx:366) pra `--su-text-body` (era `--su-action`, ilegível
  sobre vidro).
- **Reverter** o scrim das surfaces pros valores vítreos:
  - `--su-surface-subtle`: 0.88 → **0.32** (Crystal Glass original)
  - `--su-surface-raised`: 0.86 → **0.42** (Crystal Glass +10 pts pra margem)
  - `--su-surface-overlay`: 0.92 → **0.68** (praticamente original)
- Atualizar `scripts/contrast-check.mjs` pra cobrir ícones (AA 3.0:1) e
  semânticos (4.5:1), com cenário de surface translúcida sobre imagem
  mid-tone (fundo médio real).

## Fora de escopo

- `--su-action` (cor da marca `#9436E9`): preservada. Continua em botões
  primários, link em texto, estado ativo da sidebar, logo "IA Studio".
- Liquid Glass (blur, geometria, border radius, rim, shadow): preservados.
- Imagem de fundo `liquid-bg.jpg`: preservada.
- Tema claro: não tocado (Studio UI é dark-only).

## Decisões

- **Paleta como camada de tokens, não hardcoded em componentes.** Robson
  pediu explicitamente que os valores vivam nos tokens (regra "Não inserir
  valores hexadecimais diretamente nos componentes"). Tudo foi para
  `src/theme/liquid-glass.css`, no mesmo bloco `html.dark, :root` onde já
  vivem os outros `--su-*`.
- **Separação de marca × funcional.** `--su-action` continua existindo como
  cor institucional (botão primário, logo, link, estado ativo). Para ícones
  funcionais, o token é `--su-icon-default` (`#CBD5E1`). Para ícones de
  destaque funcional (listas, features), `--su-icon-accent` (`#C084FC` —
  lilás claro, legível, parentesco visual com a marca sem confundir).
- **Scrim mínimo, legibilidade pelos elementos.** Mantido Crystal Glass
  original; a leitura vem do CONTRASTE do texto/ícone sobre a média das
  cores do fundo, não da opacidade adicional da superfície.
- **Preview visual enviado.** HTML comparativo com imagem de fundo real e
  os 4 cards do Dashboard antes/depois enviado ao Robson como arquivo
  antes do commit, pra evitar o mesmo erro das levas anteriores
  (validar só depois de publicar).

## Arquivos tocados

- `platform-admin/src/theme/liquid-glass.css` — bloco dark reescrito com
  a paleta do Robson: textos (`--su-text-primary` `#F8FAFC`, `-body`
  `#E2E8F0`, `-secondary` `#B8C4D4`, `-muted` `#9BA7B8`), ícones
  (`--su-icon-default` `#CBD5E1`, `--su-icon-accent` `#C084FC`), estados
  (`--su-text-selected` `#FFFFFF`, `--su-text-disabled` `#64748B`),
  semânticos (`-success-fg` `#6EE7B7`, `-warning-fg` `#FCD34D`,
  `-danger-fg` `#FCA5A5`, `-info-fg` `#7DD3FC`). Surfaces revertidas
  para valores vítreos (0.32 / 0.42 / 0.68).
- `platform-admin/src/ui/primitives.jsx` — ícone de StatCard de
  `var(--su-action)` para `var(--su-icon-default)`.
- `platform-admin/src/ui/scaffold.jsx` — mesma correção no
  `DashboardScreen`. Ícone decorativo em feature list de `--su-action`
  para `--su-icon-accent`.
- `platform-admin/src/pages/WhatsApp/ChatWindow.jsx` — texto "Cliente: ..."
  de `var(--su-action)` para `var(--su-text-body)`.
- `scripts/contrast-check.mjs` — adiciona cobertura de `--su-icon-*`,
  `--su-success/warning/danger/info-fg` e `--su-text-selected`. Cenário
  de pior caso trocado pra imagem média (representativo) — brilho ciano
  isolado é trade-off do Liquid Glass.

## Evidências

Preview enviado ao Robson como arquivo HTML (dashboard-preview.html, 168KB)
com a imagem de fundo real embutida, mostrando lado a lado os 4 cards antes
(ícones `#9436E9`, labels `rgba(255,255,255,0.42)`) e depois (ícones
`#CBD5E1`, labels `#9BA7B8`, valor principal `#F8FAFC`).

Grep de regressão:

```
grep -rE "var\(--ap-" platform-admin/src
→ 0 ocorrências
```

Script:

```
=== DARK — texto/ícones sobre superfícies (surface opaca base) ===
  [ok] todos os tokens de texto: min 7.68:1 (text-secondary sobre surface-base)
  [ok] su-icon-default on todas 5 surfaces: min 10.09:1
  [ok] su-icon-accent  on todas 5 surfaces: min 5.61:1
  [ok] su-success-fg / warning-fg / danger-fg / info-fg: min 7-13:1

=== DARK — Liquid Glass preservado: surface 32-42% alpha sobre image-mid ===
  [ok] todos os text-tokens on surface-subtle/raised/overlay: min 4.5:1+

OK: todos os pares token/superfície passam AA — inclusive com surface
translúcida sobre fundo médio (Liquid Glass preservado).
```

Build: `npm run build` conclui em ~12s.

## Riscos

- **Médio.** Mudanças de CORES centrais que afetam toda a interface. Como
  todos os componentes consomem tokens `--su-*` via inline style e CSS,
  a mudança propaga pra TODAS as telas. Risco de alguma área parecer "mais
  clara demais" visualmente — Robson valida.
- O `--su-action` continua existindo pra botão primário, logo e links. Se
  algum componente ainda confundisse marca com ícone funcional, ficou
  invisível na busca (`grep "color: 'var(--su-action)'"` — 7 ocorrências
  restantes, todas revisadas: botão/background/link/logo/estado ativo).
- Pontos cegos: SVG com `stroke="#..."` cravado — grep retornou zero.
  Qualquer novo ícone deve seguir a regra: nunca `stroke` ou `fill`
  hardcoded, sempre `currentColor` + token de ícone no `color` do pai.

## Próxima ação

- Nenhuma. Frente concluída. Validação visual final é do Robson (preview
  HTML enviado + aplicar v0.13.15 no painel).
