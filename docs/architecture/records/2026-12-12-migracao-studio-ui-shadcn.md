---
status: concluded
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
rmme: docs/architecture/index.md
---

# Migração Studio UI → shadcn/ui (v0.13.17)

## Pedido

Robson, 12/12/2026 ~01:20, após discutir Frente 1 vs Frente 2 e descartar
tela piloto ("dor de uma só vez, remoção do band-aid"):

> Quero a Frente 1 — migrar Studio UI → shadcn/ui. Já tínhamos feito o
> Liquid Glass começando a remoção. Esse link do GitHub (Studio UI) vai
> morrer, preciso cortar o vínculo.

Decisões aprovadas:
- Tokens: padrão shadcn (`--background`, `--foreground`, `--primary`, etc.
  em HSL triplets).
- Big-bang: UMA release única, sem tela piloto.
- Só `main`: apagar `studio-workflow-sobre-v68`, trabalhar direto em `main`.
- Estratégia A escolhida (01:20): alias `@ui` preservado, conteúdo de
  `src/ui/*.jsx` 100% reescrito consumindo shadcn primitives. Os ~77 arquivos
  consumidores não mudam. Renomeação pra `src/components/ui/` fica como
  débito futuro.

## Escopo

**Instalação shadcn.** Dependências adicionadas ao `package.json`:
- Runtime: `class-variance-authority`, `tailwind-merge`, `sonner`,
  `react-hook-form`, `@hookform/resolvers`, `zod`, `@tanstack/react-table`,
  `cmdk`, `@radix-ui/react-{slot, dialog, alert-dialog, select, checkbox,
  switch, radio-group, tabs, tooltip, dropdown-menu, popover, label,
  separator, scroll-area, avatar, progress}`.
- Dev: `tailwindcss-animate`.

**Infra shadcn:**
- `src/lib/utils.js` — novo. Função `cn()` padrão shadcn (clsx + twMerge).
- `tailwind.config.js` — reescrito. Tokens shadcn em HSL triplets com
  `<alpha-value>` placeholder; plugin `tailwindcss-animate`; `brand`
  legado continua acessível apontando pro `--primary`.
- `src/index.css` — reescrito. Bloco `:root, html.dark` com tokens shadcn
  em HSL derivados da paleta aprovada do Robson (12/12/2026); tokens
  legados `--su-*` mantidos temporariamente como alias (para os ~7
  arquivos que ainda usam `var(--su-*)` direto); classes utilitárias
  do Liquid Glass (`.ap-glass`, `.ap-glass-soft`, `.ap-glass-accent`,
  `.ap-glass-field`) consumindo tokens shadcn.
- `vite.config.js` — alias `@` → `src` (convenção shadcn) adicionado;
  alias `@ui` mantido (débito futuro).

**Primitives shadcn em `src/components/ui/` (25 arquivos):**
- `button.jsx`, `card.jsx`, `input.jsx`, `textarea.jsx`, `label.jsx`,
  `dialog.jsx`, `alert-dialog.jsx`, `select.jsx`, `checkbox.jsx`,
  `switch.jsx`, `radio-group.jsx`, `tabs.jsx`, `table.jsx`, `tooltip.jsx`,
  `dropdown-menu.jsx`, `popover.jsx`, `sonner.jsx`, `badge.jsx`,
  `separator.jsx`, `scroll-area.jsx`, `avatar.jsx`, `progress.jsx`,
  `skeleton.jsx`, `sheet.jsx`, `alert.jsx`.
- Cada um segue a implementação oficial shadcn (Radix primitives + CVA +
  cn + tailwind classes).

**Wrappers em `src/ui/*.jsx` (API preservada, internals shadcn):**
Cada arquivo começa com cabeçalho explícito `IMPLEMENTAÇÃO SHADCN SOB ALIAS
LEGADO (@ui)` e cita o débito futuro de renomeação. Reescritos:
- `primitives.jsx` — `Button` (CVA), `IconButton`, `Spinner` (Loader2),
  `Badge` (shadcn badge), `Card` (envelopa `.ap-glass`), `EmptyState`,
  `Banner` (shadcn Alert), `Avatar` (shadcn Avatar), `CopyButton` (sonner),
  `StatCard`, `DescriptionList`. Cor dos ícones em StatCard: `--su-icon-default`
  (correção da v0.13.15 preservada).
- `form.jsx` — `Field`, `Input`, `TextArea`, `Select` (select HTML nativo
  mantido por compat com `<option>` children em 24 páginas; Radix Select
  fica no débito futuro), `Checkbox`, `Radio`, `Switch`, `NumericInput`,
  `CheckGroup`, `FormGrid`, `FormRow`, `PhoneInput`.
- `overlay.jsx` — `Modal` (shadcn Dialog), `Drawer` (shadcn Sheet),
  `ConfirmDialog` (shadcn AlertDialog), `Tabs` (implementação própria —
  API `items=[{id,label}]` não combina com Radix Tabs), `SegmentedControl`.
- `data.jsx` — `DataTable` (shadcn Table), `Timeline`, `Pagination`.
- `toast.jsx` — `ToastProvider` (sonner `<Toaster>`), `useToast()`
  (API legada preservada; dispara `sonner.toast.*` por baixo).
- `icon.jsx` — já consumia lucide-react (mesma base shadcn): sobreviveu
  intocado; só cabeçalho adicionado.
- `scaffold.jsx` — Compõe `Screen`/`DetailScreen`/`ListScreen`/
  `DashboardScreen`/`FormScreen`/`WizardScreen`/`AuthScreen`/`PageHeader`
  usando os wrappers acima (que agora são shadcn por baixo). API 100%
  preservada; inclusive o fix v0.13.16 (tabs como array).
- `appshell.jsx` — compõe `Avatar`, `Badge`, `Drawer`, `SegmentedControl`
  (todos shadcn-backed); cabeçalho adicionado.

**Deps internas Liquid Glass removidas:**
- Nenhum arquivo em `src/ui/` importa mais `@liqui-design/glass`. A classe
  `.ap-glass` agora é CSS puro em `src/index.css` (background + blur +
  border + shadow usando tokens shadcn). O package `@liqui-design/glass`
  continua em `package.json` até o AppShell (que ainda usa
  `LiquiThemeProvider` em `main.jsx`) migrar — débito futuro.

## Fora de escopo (débito futuro, documentado)

1. **Renomear `src/ui/` → `src/components/ui/`** e trocar alias `@ui` nos
   ~77 arquivos consumidores. Convenção shadcn padrão. Enquanto esse
   remendo ("conteúdo shadcn sob path legado") não é pago, cada arquivo
   em `src/ui/` tem cabeçalho explícito dizendo que é implementação shadcn
   e que precisa ser movido.
2. **Migrar `src/ui/form.jsx` Select pra Radix Select** — hoje é `<select>`
   HTML nativo porque 24 páginas passam `<option>` como children. Migrar
   pra Radix exige refatorar cada consumidor (SelectTrigger + SelectValue
   + SelectContent + SelectItem).
3. **Remover `@liqui-design/glass` do `main.jsx`** — ainda é usado pelo
   `LiquiThemeProvider` wrapper. Substituir por nada (classes `.ap-glass`
   já são CSS puro em `src/index.css`).
4. **Remover `src/theme/liquid-glass.css`** — hoje redundante com
   `src/index.css` (define os mesmos `--su-*`). Mantido durante a
   migração pra não quebrar imports; conteúdo útil (imagem de fundo,
   classes `.su-appshell/.su-sidebar/.su-topbar`) migrar pra outro lugar
   antes de apagar.
5. **react-hook-form + zod**: instalados mas não consumidos (pra formulários
   futuros em shadcn pattern). `Form` wrapper no `src/components/ui/` fica
   pra quando o primeiro formulário migrar pra esse pattern.

## Evidências

- **Build**: `npm run build` conclui em ~10s. Zero erro.
- **29 arquivos** no projeto consomem agora `@/components/ui/*` ou
  `@/lib/utils` — todos os wrappers de `src/ui/*.jsx` + shadcn primitives.
- **25 arquivos** de shadcn primitives em `src/components/ui/`.
- **8 arquivos** em `src/ui/*.jsx` com cabeçalho explícito de "IMPLEMENTAÇÃO
  SHADCN SOB ALIAS LEGADO" (toast, primitives, form, overlay, data, icon,
  scaffold, appshell).
- **0 arquivos** de página precisaram ser tocados (77 arquivos importadores
  de `@ui` continuam intocados).
- Deps instaladas e presentes no `package.json`.

## Riscos

- **Alto**. 25 arquivos novos + 8 reescritos. Primeiro deploy pode revelar
  "buracos" visuais (padding, raio, espaçamento diferentes do Studio UI
  original). Robson pediu "dor de uma só vez" — essa é a dor.
- **Mitigação**: API pública dos wrappers preservada 1:1 com o Studio UI
  original. Lógica das páginas não mudou.
- **Pontos frágeis**: `Select` (HTML nativo em vez de Radix), `Tabs`
  (implementação própria em vez de Radix) — por compat com API legada.

## Próxima ação

- Robson aplica v0.13.17 no painel.
- Se aparecer "buraco" visual em tela específica, vira hotfix v0.13.18 com
  ajuste no wrapper correspondente.
- Frente 2 (animate-ui em cima do shadcn) só depois de v0.13.17 estar
  rodando estável — `npx @animate-ui/cli animate all` nos componentes de
  `src/components/ui/`.
- Liquidar os 5 débitos futuros em releases dedicadas (v0.13.18+): cada
  um é mudança cirúrgica, bem menor que esta migração.
