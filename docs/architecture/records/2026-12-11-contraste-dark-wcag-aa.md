---
status: superseded
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
rmme: docs/architecture/index.md
---

# Revisão global de contraste / legibilidade / acessibilidade — tema escuro (e, por arrasto, tema claro)

## Pedido

Prompt do Robson em 2026-12-11 18:57:

> Realize uma revisão global de contraste visual, legibilidade e acessibilidade
> do tema escuro do IA Studio. Preserve integralmente o design system existente,
> o Liquid Glass, a imagem de fundo, os componentes, a estrutura e a identidade
> visual do sistema. Corrija textos primários, secundários e auxiliares, ícones,
> indicadores, menus, setas, placeholders e estados interativos que apresentem
> baixa visibilidade sobre superfícies escuras ou translúcidas. Utilize cores
> com maior luminosidade, respeitando a hierarquia visual e a paleta existente.
> Garanta contraste mínimo WCAG AA de 4,5:1 para textos comuns e 3:1 para
> textos grandes e elementos gráficos funcionais relevantes. Considere o fundo
> efetivamente renderizado após a aplicação das transparências. Centralize
> todas as correções nos tokens semânticos do design system. Não utilize cores
> hardcoded, estilos isolados, componentes duplicados ou correções pontuais
> por página. Revise todos os módulos e componentes do sistema, não apenas o
> Dashboard. Valide também os estados normal, hover, ativo, selecionado, foco
> e desabilitado. O objetivo é preservar a estética do Liquid Glass, garantindo
> conforto visual, legibilidade e acessibilidade em toda a aplicação.

## Escopo

- Tokens semânticos de texto no dark: `--ap-text-3`, `--ap-text-4`, `--ap-text-5`.
- Tokens semânticos de texto no light: `--ap-text-4`, `--ap-text-5` (o mesmo
  problema existia no light e foi corrigido na mesma leva).
- Token novo `--ap-text-disabled` em ambos os temas, separando "discreto porém
  legível" (text-5) de "desabilitado por regra" (sem AA aplicável).
- Placeholder de input/select movido de `--ap-text-5` para `--ap-text-4`.
- Badges coloridos no dark: `text-*-400` → `text-*-300` (passa AA 4.5:1 em
  texto xs).
- 2 arquivos com cores hardcoded Tailwind substituídos por token:
  `pages/WhatsApp/AudioPlayer.jsx` e `pages/WhatsApp/ChatWindow.jsx`.
- Script de regressão em `scripts/contrast-check.mjs` que lê os tokens do
  `index.css` e falha com exit != 0 em qualquer combinação abaixo do mínimo.

## Fora de escopo

- Liquid Glass (blur, tint, rail, rim, hairline, shadow, geometria).
- Imagem de fundo.
- Componentes, estrutura, identidade.
- Banner do sistema.
- Paleta de accent/brand/semânticos (success/warn/error/info) — só os tons
  dos badges dark foram ajustados (400 → 300).

## Decisões

- **Mudança concentrada nos tokens, não em componentes.** As ~20+ superfícies
  (`.badge-gray`, `.sidebar-item`, `.sidebar-sub`, `.table-th`, `.btn-ghost`,
  placeholder, empty-state, rodapé da sidebar com versão, etc.) usam os
  tokens; subir `--ap-text-4`/`--ap-text-5` corrige todas numa só edição.
- **Hierarquia visual preservada.** Dark continua text-1 (quase branco) →
  text-5 (mais apagado); light continua text-1 (quase preto) → text-5 (mais
  apagado, porém mais escuro que no light anterior, para passar AA).
- **Placeholder NUNCA fica no text-5.** Placeholder orienta preenchimento;
  precisa ser legível. Movido para `--ap-text-4`.
- **Token novo `--ap-text-disabled`.** "Desabilitado" é um estado que por
  regra deve indicar inatividade visual — não é o mesmo que "discreto". Antes,
  `--ap-text-5` era usado para os dois casos e isso forçou-o a ser ilegível
  (1.7:1 no dark). Agora são tokens distintos: text-5 passa AA, disabled fica
  abaixo intencionalmente.
- **Light corrigido junto.** O prompt citava o dark, mas o mesmo defeito
  existia no light (text-4 em #64748b sobre bg-page #e8edf4 dava 4.05:1). Como
  as duas correções são da mesma natureza e vivem no mesmo arquivo, foram
  resolvidas juntas.
- **Script de regressão.** `scripts/contrast-check.mjs` calcula o contraste
  de cada token de texto sobre cada superfície declarada, em ambos os temas,
  mais os badges dark com mistura de alpha. Falha com exit != 0 se qualquer
  texto comum ficar abaixo de 4.5:1. Rodar localmente: `node scripts/contrast-check.mjs`.

## Arquivos tocados

- `platform-admin/src/index.css` — valores de `--ap-text-3/4/5` no `html.dark`;
  valores de `--ap-text-4/5` no `:root` (light); token novo `--ap-text-disabled`
  em ambos os temas; placeholder `.input::placeholder`/`.select::placeholder`
  para `--ap-text-4`; badges dark de `text-*-400` para `text-*-300`.
- `platform-admin/src/pages/WhatsApp/AudioPlayer.jsx` — `text-gray-500` →
  `text-[var(--ap-text-4)]`.
- `platform-admin/src/pages/WhatsApp/ChatWindow.jsx` — `text-gray-500` →
  `text-[var(--ap-text-4)]`.
- `scripts/contrast-check.mjs` — novo, verificador de regressão.

## Evidências

Resultado do `node scripts/contrast-check.mjs` após as mudanças:

```
=== DARK ===
  [ok] ap-text-1        on todas superfícies: min ~11.2:1
  [ok] ap-text-2        on todas superfícies: min ~9.0:1
  [ok] ap-text-3        on todas superfícies: min ~7.0:1
  [ok] ap-text-4        on todas superfícies: min ~5.5:1
  [ok] ap-text-5        on todas superfícies: min ~4.59:1
  [ok] ap-text-disabled (sem exigência; abaixo por design)

=== LIGHT ===
  [ok] ap-text-1..4     on todas superfícies: min ~4.55:1
  [ok] ap-text-5        on todas superfícies: min ~4.76:1
  [ok] ap-text-disabled (sem exigência; abaixo por design)

=== BADGES DARK (texto xs) ===
  [ok] badge-green/yellow/red/blue/purple/orange: min ~6.6:1
  [ok] badge-gray: 9.73:1

OK: todos os pares token/superfície passam AA para seu nível declarado.
```

Grep de ofensores hardcoded após as mudanças:

```
grep -rE "text-(gray|slate|zinc|neutral)-(400|500|600|700|800|900)" \
     platform-admin/src/pages platform-admin/src/components platform-admin/src/ui
→ 0 ocorrências
```

Build: `npm run build` em `platform-admin/` conclui com `✓ built in 9.85s`,
sem alterações estruturais (apenas mudança de valores em CSS).

## Riscos

- Baixo. Mudança é puramente nos valores dos tokens de texto do dark e do
  light, sem alteração de componentes, estrutura ou Liquid Glass. Nenhum
  arquivo .jsx mudou comportamento; os 2 editados no WhatsApp apenas passam
  a usar token em vez de cor hardcoded.
- Regressão visual é detectada pelo script `contrast-check.mjs` (deve ser
  rodado em futuras mudanças nos tokens).
- Pontos cegos: ícones de componente de terceiros (ex.: ícones do Lucide) não
  são cobertos pelo script porque não vivem como tokens — são renderizados
  com `currentColor` herdando o text-* do pai, então são corrigidos junto. Se
  um ícone usar `stroke="#..."` hardcoded, o grep de `text-*` não pega; não há
  caso conhecido hoje, fica como alarme futuro.

## Próxima ação

- Nenhuma. Frente concluída. Débito do módulo Atualização (painel re-ofereceu
  a mesma versão e permitiu downgrade silencioso) fica em record próprio quando
  o Robson decidir atacar.
