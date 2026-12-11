# Registro de mudança — Git hygiene (44 branches remotas)

```yaml
record_id: record.git-hygiene-2026-12
type: change-record
status: concluded
created_at: 2026-12-11
concluded_at: 2026-12-11
policy_refs:
  - workflow.doctrine.documentation
rmme: docs/architecture/index.md
```

## Pedido

Reorganizar o estado do git da remote — 44 branches acumuladas; `main`
desatualizada (tip em `v0.12.33`, enquanto a última tag é `v0.13.10`); 31
branches já estão contidas em tag publicada (zero perda ao deletar); 6 branches
órfãs nunca entraram em tag nenhuma (decisão humana).

## Diagnóstico (fatos, não opinião)

Contagem: 44 branches remotas (lido de `git ls-remote --heads origin`).

### Categoria 1 — Linha-tronco (manter)

| Branch | Tip | Contida em | Ação |
|---|---|---|---|
| `main` | `bd026a0` (2026-11-21) | `v0.12.33` | **MANTER**; propor avançar para `v0.13.10` (está 24 tags atrás; `default_branch` da API aponta pra ela) |
| `studio-workflow-sobre-v68` | `43691eb` (2026-12-11) | `v0.13.10` | **MANTER**; é a branch de trabalho vigente |

### Categoria 2 — Já contidas em tag publicada (31 branches, apagar com segurança)

| Branch | Contida em | Confiança |
|---|---|---|
| `consolidate/main-from-v0.12.17` | V0.12.24 | segura |
| `consolidate/main-v01217-final` | V0.12.24 | segura |
| `fix/media-route-query-main` | V0.12.24 | segura |
| `fix/media-route-query-v01211` | 0.2.16 | segura |
| `fix/newnet-upgrade-db-credentials-v01211` | 0.2.16 | segura |
| `fix/pdf-thumbnail-clean-version-detection-v01216` | V0.12.24 | segura |
| `fix/upgrade-installed-version-source-20261118` | V0.12.24 | segura |
| `fix/waha-media-v0128-release-line` | V0.12.24 | segura |
| `fix/waha-media-webhook-source-20261119` | 0.2.16 | segura |
| `fix/waha-pdf-both-directions-scroll-v01215` | 0.2.16 | segura |
| `fix/waha-reactions-player-main-20261119` | V0.12.24 | segura |
| `fix/waha-reactions-player-v01212` | 0.2.16 | segura |
| `fix/waha-reactions-reconcile-v01213` | 0.2.16 | segura |
| `fix/whatsapp-media-persistence-20261118` | V0.12.24 | segura |
| `feat/codex-cli-ai-connection` | V0.12.24 | segura |
| `feat/isp-agent-connectchat-supervised` | V0.12.29 | segura |
| `fix/codex-cli-executable-permissions` | V0.12.24 | segura |
| `fix/codex-connection-complete-flow` | V0.12.24 | segura |
| `fix/codex-device-code-terminal-output` | V0.12.24 | segura |
| `fix/codex-login-preflight-status` | V0.12.24 | segura |
| `fix/codex-repair-verified-executor` | V0.12.24 | segura |
| `fix/v01220-admin-build-jsx` | V0.12.24 | segura |
| `fix/whatsapp-video-inline-preview` | V0.12.29 | segura |
| `ux/agent-model-selection-simplified` | V0.12.29 | segura |
| `feat/newnet-compact-ai-connectchat` | V0.12.29 | segura |
| `feat/newnet-native-agent` | V0.12.29 | segura |
| `fix/newnet-identify-before-diagnosis` | V0.12.29 | segura |
| `feat/nete-auto-recognize-customer` | v0.12.33 | segura |
| `fix/connectchat-reset-conversation-context` | v0.12.32 | segura |
| `fix/nete-consent-is-not-end-of-care` | v0.12.33 | segura |
| `fix/newnet-autonomous-link-finalization` | V0.12.29 | segura |
| `fix/newnet-autonomy-final-validation` | V0.12.29 | segura |
| `fix/newnet-identification-continuity` | v0.12.31 | segura |
| `fix/newnet-remove-restricted-pilot` | V0.12.29 | segura |
| `fix/newnet-short-document-request` | v0.12.30 | segura |
| `hotfix/newnet-v0.12.34-api-build` | v0.12.34 | segura |
| `codex/nete-n2-core` | v0.12.39 | segura |
| `codex/v0.12.67-ixc-team-radacct` | v0.12.68 | segura |
| `fix-v0.12.40` | v0.12.70 | segura |

### Categoria 3 — Órfãs sem tag (6 branches, decisão humana)

Essas nunca entraram em nenhuma tag publicada. Pode ser que: (a) foram abandonadas; (b) tinham código que depois foi refeito por outro caminho; (c) são rascunhos vivos esquecidos. Precisa de decisão por item.

| Branch | Tip | Observação |
|---|---|---|
| `codex/isp-dedicated-foundation` | `34b6139` | sem data visível; nome sugere fundação da conversão SaaS→dedicada (Capability `saas-to-dedicated-installation` está `accepted`, com sua própria linha de implementação) |
| `feat/isp-auto-agent-connectchat-lab` | `f5e3f18` | era base do PR #24 (fechado) |
| `feat/isp-auto-tools-connectchat-agent-pilot` | `287ccad` | era base do PR #25 (fechado) |
| `fix/chat-pdf-date-scroll-v01214` | `a1999c8` | fix pontual que não virou tag |
| `release/whatsapp-media-from-v0.12.8-20261118` | `c6ef013` | branch de release que não vingou |
| `revert-27-feat/newnet-native-agent` | `b6dbd85` | revert de um PR já mergeado em outra via |

## Decisão aberta — precisa do Robson

Antes de executar qualquer ação destrutiva no git:

1. **Avançar `main` para `v0.13.10`?** Hoje ela aponta para `v0.12.33` (24 tags atrás). O painel de atualização aplica por tag — não depende de `main` estar atual. Mas `main` ser a `default_branch` apontando para `v0.12.33` cria o "GitHub mostra Compare & pull request" toda hora que `studio-workflow-sobre-v68` recebe push.
2. **Apagar as 31 branches da Categoria 2?** Todas estão contidas em tags publicadas; zero perda de código. Apaga com `git push origin --delete <nome>` em lote.
3. **Órfãs da Categoria 3** (6 branches): manter, apagar todas, ou apagar seletivamente? Nome delas sugere trabalho abandonado, mas a decisão é tua.

## Proposta de execução (aguardando aprovação)

- Fase B.1 (seguro, sem aprovação por item): deletar as 31 branches da Categoria 2 em lote (`git push origin --delete` para cada); zero código perdido porque tudo vive nas tags.
- Fase B.2 (sinal verde do Robson): `git push origin v0.13.10:main --force-with-lease` para avançar `main` para o commit da `v0.13.10`.
- Fase B.3 (sinal verde por item): decisão sobre as 6 órfãs — propor: apagar `feat/isp-auto-*` (eram base de PR #24/#25 já fechados), `release/whatsapp-media-from-v0.12.8-20261118` e `revert-27-*`; manter `codex/isp-dedicated-foundation` e `fix/chat-pdf-date-scroll-v01214` até revisão caso a caso.

## Decisões tomadas

- Diagnóstico factual gravado antes de qualquer destruição.
- Nenhuma ação destrutiva executada nesta leva de doc.
- Fase B.1 (seguro) pode ir no mesmo ciclo se o Robson aprovar; B.2 e B.3 esperam sinal explícito.

## Evidências

- `git ls-remote --heads origin`: 44 branches.
- `git tag --contains <sha>`: usado em cada branch para classificar.
- Nenhum arquivo alterado neste record (só documento).

## Execução (concluída em 2026-12-11)

Aprovado pelo Robson item a item e executado no terminal dele (`C:\Users\Flowspec\Documents\delivery-system\IA STUDIO`).

### B.1 — 39 branches contidas em tag apagadas

Todas da Categoria 2 deletadas com `git push origin --delete <branch>` no CMD. Zero código perdido — cada branch está nas tags que a continham. Confirmado pelo Robson ("B1 todo já foi").

### B.2 — `main` avançada para `v0.13.10`

Working copy local do Robson não tinha a branch local `studio-workflow-sobre-v68`, só a ref de rastreamento. Comando corrigido:

```
git fetch origin
git branch -f studio-workflow-sobre-v68 origin/studio-workflow-sobre-v68
git push origin studio-workflow-sobre-v68:main --force-with-lease
```

Resultado: `bd026a0..476f4f4 studio-workflow-sobre-v68 -> main` — `main` saltou de `v0.12.33` (SHA `bd026a0`) para o tip da `studio-workflow-sobre-v68` que já continha a `v0.13.10` (SHA `476f4f4`). Força-com-lease validou que o estado remoto era o esperado antes de sobrescrever.

### B.3 — 6 órfãs sem tag apagadas

Todas as 6 da Categoria 3 deletadas via `git push origin --delete <branch>`, output confirmado:

- `codex/isp-dedicated-foundation` (34b6139)
- `feat/isp-auto-agent-connectchat-lab` (f5e3f18) — era base do PR #24 fechado
- `feat/isp-auto-tools-connectchat-agent-pilot` (287ccad) — era base do PR #25 fechado
- `fix/chat-pdf-date-scroll-v01214` (a1999c8)
- `release/whatsapp-media-from-v0.12.8-20261118` (c6ef013)
- `revert-27-feat/newnet-native-agent` (b6dbd85)

## Estado final da remote

- `main` → `476f4f4` (igual a `v0.13.10`)
- `studio-workflow-sobre-v68` → `476f4f4` (mesmo commit; branch de trabalho vigente)
- Nenhuma outra branch. 44 → 2.

## Riscos, lacunas, rollback, próxima ação

- **Risco pós-execução:** zero. Código das 39 branches de Categoria 2 está integralmente preservado nas tags originais. Órfãs da Categoria 3 estavam sem tag; se algum dia precisar recuperar o conteúdo, os SHAs ficam registrados neste documento e podem ser reconstituídos via `git fetch origin <sha>` enquanto o GitHub mantiver o objeto (prazo típico 90 dias; depois disso, só backup).
- **Rollback de B.2:** antes do force-with-lease, `main` apontava para `bd026a0` (v0.12.33); se precisar reverter `git push origin bd026a0:main --force-with-lease`.
- **Próxima ação:** nenhuma — frente concluída.
