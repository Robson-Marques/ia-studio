# Módulo `core/` — Identidade e governança locais

Infra **local da aplicação dedicada** (sem tenant, sem organização/workspace).
Há um único ator: o usuário local da aplicação. Guards globais `JwtAuthGuard` +
`PermissionsGuard`; permissões `dominio.acao` no catálogo único
(`permissions.constants.ts`). Reúne os submódulos de fundação consumidos por
todo o resto da API.

## Submódulos e endpoints

| Submódulo | Rotas | Permissão |
|---|---|---|
| `auth/` | `POST /auth/login` (`@Public`), `GET /auth/me`, `POST /auth/change-password` | login público; demais autenticadas |
| `users/` | `GET /users`, `GET /users/:id`, `POST /users`, `PATCH /users/:id`, `DELETE /users/:id`, `POST /users/:id/activate` | `CORE_USERS_READ` / `CORE_USERS_WRITE` / `CORE_USERS_INACTIVATE` |
| `profiles/` | `GET /profiles/permissions-catalog`, `GET /profiles`, `GET /profiles/:id`, `POST /profiles`, `PATCH /profiles/:id`, `DELETE /profiles/:id` | `CORE_PROFILES_READ` / `CORE_PROFILES_WRITE` |
| `settings/` | `GET /settings`, `GET /settings/:key`, `PUT /settings/:key` | `CORE_SETTINGS_READ` / `CORE_SETTINGS_WRITE` |
| `flags/` | `GET /flags/effective`, `GET/POST/PATCH/DELETE /administration/flags*` | `SYSTEM_MAINTAIN` (exceto `flags/effective`) |
| `invites/` | `GET /invites`, `POST /invites`, `DELETE /invites/:id`, `POST /auth/invites/:token/accept` (`@Public`) | `CORE_INVITES_READ` / `CORE_INVITES_WRITE` |
| `audit/` | `GET /audit` (consulta do log de auditoria) | `CORE_AUDIT_READ` |
| `seed/` | — (sem rota) | semeia/sincroniza no boot |

## Decisões

- **Ator único local.** Não há `PLATFORM_ADMIN` nem guard de Console SaaS; a
  autorização é sempre por perfil local (ACL). Perfis definem o conjunto de
  permissões; o perfil Administrador herda as permissões novas.
- **`SettingsService` é a fonte de `system_settings`** — a configuração local da
  instância consumida por vários módulos (feature flags de usuário, ids curados,
  toggles). Mutations sensíveis são auditadas.
- **`seed/` sincroniza no boot.** O perfil Administrador é re-sincronizado a cada
  boot da API, para que instalações já provisionadas recebam permissões novas sem
  intervenção manual.
- **Mutations sensíveis auditadas** (`@Auditable`) com diff e redact de
  `password`/`token`/`secret`/`api_key`/`cpf`.

## Consumidores

`auth` embasa o `JwtAuthGuard` global; `profiles` + o catálogo de permissões
embasam o `PermissionsGuard`; `SettingsService` é consumido transversalmente
(AI/ConnectChat, comm, isp, system, dashboards). Nenhum campo operacional novo
recebe `organization_id`/`workspace_id`/`environment_id`.
