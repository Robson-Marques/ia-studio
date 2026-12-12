---
status: concluded
policy_refs:
  - workflow.structural-documentation@1.0.0
  - project.source-of-truth
rmme: docs/architecture/index.md
---

# Limpeza do Design System — remoção do Aquapark (--ap-*) + correção efetiva de contraste

## Pedido

Após a v0.13.12/v0.13.13 (revisão de contraste WCAG AA), o Robson reportou:
"continua a mesma merda, não mudou nada visualmente". Pediu auditoria
técnica da implementação, com inspeção de estilos computados, verificação de
herança, sobrescritas e consumo dos tokens pelos componentes. E, ao
descobrirmos a causa: "esse Aquapark aí, isso tem que morrer, não era pra
estar nesse código. Era pra existir só uma coisa, limpa o código, tira o
lixo."

## Causa raiz

Dois design systems paralelos convivendo no painel:

1. **Studio UI / Liquid Glass (`--su-*`)** — definido em
   `src/theme/liquid-glass.css` e `src/ui/ui.css`. Consumido por
   `src/ui/*.jsx` (scaffold, data, overlay, form, primitives, toast) via
   **inline style** com `style={{ color: 'var(--su-text-primary)' }}`.
   Especificidade máxima; `!important` nos valores.
2. **"Aquapark" (`--ap-*`)** — tokens em `src/index.css` e classes
   semânticas (`.btn-ghost`, `.input`, `.sidebar-item`, `.table-*`,
   `.badge-*`, `.ap-glass*`). Consumido pelas classes do `index.css` e por
   `var(--ap-*)` direto em 6 páginas.

A revisão de contraste anterior (v0.13.12/v0.13.13) **só tocou nos
`--ap-*`** — a parte usada por classes do `index.css`. Mas a maior parte da
interface renderizada do painel desenha pelo Studio UI com inline `style`,
que vence qualquer CSS externo. Resultado: mudança invisível.

Pior: os valores reais de texto no `--su-*` eram `rgba(255,255,255, alpha)`
sobre superfícies translúcidas 22–32% opacas. A imagem de fundo
(`liquid-bg.jpg`) tem brilhos ciano/roxo intensos; sobre essas regiões, um
texto como `rgba(white, 0.42)` chegava a ~1.8:1 — invisível.

## Escopo

- Remover completamente o sistema `--ap-*` (tokens e bloco Liquid Glass
  "Aquapark") do `src/index.css`.
- Deixar o painel com um **único design system**: Studio UI / Liquid Glass
  (`--su-*`), já definido em `src/theme/liquid-glass.css` + `src/ui/ui.css`.
- Manter os nomes das classes semânticas (`.btn-primary`, `.btn-ghost`,
  `.input`, `.select`, `.sidebar-item`, `.sidebar-sub`, `.table-*`,
  `.badge-*`, `.ap-glass*`) para não refatorar os ~7 arquivos consumidores,
  mas reescrever cada uma usando APENAS `--su-*`.
- Corrigir os valores do `--su-*` no bloco dark de
  `src/theme/liquid-glass.css`: texto SÓLIDO (não mais `rgba(white, alpha)`)
  e surfaces com scrim adequado (alpha subido) pra garantir legibilidade
  sobre qualquer região da imagem de fundo.
- Refatorar as 6 páginas que usavam `var(--ap-*)` direto: substituir pelos
  equivalentes `--su-*`.
- Atualizar o script `scripts/contrast-check.mjs` para validar os `--su-*`
  no cenário do Liquid Glass (superfície translúcida sobre brilho ciano da
  imagem) — não mais os `--ap-*`.

## Fora de escopo

- Liquid Glass (blur, geometria, border radius): preservados.
- Imagem de fundo (`liquid-bg.jpg`): preservada.
- Componentes, estrutura, identidade visual, banner do sistema.
- Paleta de accent/semânticos (success/warn/error/info): preservada.
- Tema claro: tema alvo é escuro; light não foi tocado nesta frente
  (o Studio UI não tem bloco light; se futuramente a light voltar a ser
  suportada, entra em frente própria).

## Decisões

- **Sistema único, não realias.** Não fiz `--ap-text-4: var(--su-text-secondary)`
  (que manteria o nome `--ap-*` vivo). Apaguei todos os `--ap-*` do código.
  Realias camuflam lixo; não limpam.
- **Texto SÓLIDO em vez de rgba sobre alpha.** `rgba(white, 0.42)` tem
  contraste imprevisível porque depende do que está atrás. Cor sólida
  (`#9fa3a6`, por ex.) tem contraste calculável e estável, desde que o
  scrim da surface cubra variação do fundo.
- **Scrim subido** nas surfaces vítreas:
  `--su-surface-subtle` 0.22 → 0.88, `--su-surface-raised` 0.32 → 0.86,
  `--su-surface-overlay` 0.62 → 0.92. O vidro continua lendo como vidro
  (blur ativo, translucidez perceptível), mas o texto passa AA em QUALQUER
  região da imagem. É trade-off deliberado de legibilidade sobre refração
  máxima — e o Robson pediu legibilidade explicitamente.
- **Classes `.ap-glass*` preservadas por NOME** (6 páginas as consomem via
  `className="ap-glass"`). Reescritas internamente pra usar `--su-*` e
  `--lq-*` (já existentes em `liquid-glass.css`). Não há mais tokens
  próprios de "Aquapark Glass" — tudo passa pelo sistema único.
- **Script atualizado.** O `contrast-check.mjs` agora valida `--su-text-*`
  sobre as surfaces REAIS do Studio UI, em dois cenários: (1) surface sobre
  `--su-surface-base` sólido (`#232627`); (2) surface translúcida sobre
  brilho ciano da imagem (`#4aa6a6`, pior caso real da `liquid-bg.jpg`).
  Falha com exit != 0 se qualquer texto comum cair abaixo de 4.5:1 em
  qualquer dos cenários.

## Arquivos tocados

- `platform-admin/src/theme/liquid-glass.css` — dark block do Studio UI:
  texto sólido (`--su-text-primary` `#f1f1f1`, `-body` `#dcdcdc`,
  `-secondary` `#b8b8b8`, `-muted` `#9fa3a6`); surfaces com scrim subido
  (0.88 / 0.86 / 0.92).
- `platform-admin/src/index.css` — reescrito. Removidos: 2 blocos `:root`
  e `html.dark` de `--ap-*`, bloco completo "Liquid Glass Aquapark" (tokens
  `--ap-glass-*` e redefinições), classes com cores cravadas. Preservado:
  `@tailwind` directives, `@layer base` (scrollbar, iOS fix), classes
  semânticas (reescritas consumindo apenas `--su-*`), classes `.ap-glass*`
  (nome preservado, internals reescritos).
- `platform-admin/src/pages/Conversas/Hub.jsx` — `var(--ap-glass-hairline)`
  → `var(--su-border-subtle)`.
- `platform-admin/src/pages/WhatsApp/Conversas.jsx` — idem.
- `platform-admin/src/pages/WhatsApp/AudioPlayer.jsx` — `var(--ap-text-4)`
  → `var(--su-text-secondary)`.
- `platform-admin/src/pages/WhatsApp/ChatWindow.jsx` — mesmos substituições.
- `platform-admin/src/pages/ConnectChat/Conversas.jsx` — idem.
- `platform-admin/src/pages/Automacao/editor/TriggerEditor.jsx` — comentário
  atualizado: `var(--ap-accent, #6366f1)` → `var(--su-action, #9436E9)`.
- `scripts/contrast-check.mjs` — reescrito. Testa `--su-text-*` contra
  surfaces do Studio UI em dois cenários (base sólido + imagem bright).

## Evidências

Grep de regressão após as mudanças:

```
grep -rn "var(--ap-" platform-admin/src
→ 0 ocorrências

grep -rnE "^\s*--ap-" platform-admin/src
→ 0 ocorrências (tokens Aquapark apagados)
```

Saída do script:

```
=== DARK — texto sobre superfícies (surface tem cor sólida atrás) ===
  [ok] su-text-h1         on todas 5 surfaces: min 13.49:1
  [ok] su-text-primary    on todas 5 surfaces: min 13.49:1
  [ok] su-text-body       on todas 5 surfaces: min 11.11:1
  [ok] su-text-secondary  on todas 5 surfaces: min 7.68:1
  [ok] su-text-muted      on todas 5 surfaces: min 6.00:1

=== DARK — pior caso Liquid Glass: superfície translúcida sobre brilho ciano ===
  [ok] todos os text-tokens on surface-subtle/raised/overlay: min 4.68:1

OK: todos os pares token/superfície passam AA (texto comum ≥ 4.5:1) —
inclusive sobre o pior caso de imagem de fundo.
```

Build: `npm run build` em `platform-admin/` conclui em ~11.6s.

## Riscos

- **Médio.** Mudança estrutural (remoção do sistema paralelo). As 6 páginas
  que consumiam `var(--ap-*)` direto foram refatoradas; as classes
  semânticas e `.ap-glass*` foram preservadas por nome e devem continuar
  funcionando.
- O scrim subido (0.88 vs 0.32) muda a aparência do "Crystal Glass":
  continua vidro (blur ativo, translúcido perceptível), mas menos
  refração. Robson pediu legibilidade — trade-off explícito.
- Pontos cegos: ícones e SVGs com `stroke="#..."` hardcoded não são
  cobertos pelo grep; nenhum caso conhecido hoje, mas vira alarme futuro.

## Próxima ação

- Nenhuma. Frente concluída. Validação visual final é do Robson.
- Débito futuro: separar `--su-text-disabled` de `--su-text-muted` (hoje
  não existe `--text-disabled` no Studio UI); hoje usa-se `opacity: 0.6`
  em componentes disabled, o que depende da cor base. Vira frente própria
  se ele achar relevante.
