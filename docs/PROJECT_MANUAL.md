# Project manual

What has been built, how it works, and how to extend it. Read [WORKING_RULES.md](WORKING_RULES.md) before changing code and [MSSQL_SCHEMA_GUIDE.md](MSSQL_SCHEMA_GUIDE.md) before changing the database.

## 1. Requirements and where they live

| Requirement | Implementation |
| --- | --- |
| Language | Plain JavaScript: React (JSX) frontend and a CommonJS backend with no build step |
| Homepage | `features/home/HomePage` (public landing page) |
| Login with username and password, JWT access + refresh | `features/auth/LoginPage`, backend `modules/auth` |
| Left menu after login | `components/layout/Sidebar`, built from the permissions returned by the API |
| Admin screens, read/write per screen | Screens table + `RoleScreenAccess`; `requireAccess` on every route; `usePermission` / `RequireAccess` in the UI |
| Role, department, user creation, edit, delete | `CrudPage` driven screens: Users, Roles, Departments |
| Map role with department | Role mapping screen (`RoleDepartments`); users can only get roles mapped to their department |
| View roles, departments and users together | Access overview screen (summary cards + tabbed read-only tables) |
| Who created, edited, deleted and when | Audit columns on every master row, `dbo.AuditLogs`, `logs/audit-DATE.log`, Audit logs screen |
| Notification popup in the header | `NotificationBell` (unread badge, polling, infinite scroll, mark as read), backend `modules/notifications` |
| Responsive, attractive UI, reusable components | Tailwind 4 design tokens, mobile drawer, bottom-sheet modals, `components/ui` kit |
| Lazy loading tables, no lag | Cursor pagination on the server, windowed (virtualised) rows and infinite loading on the client |
| i18n | `i18next`, English and Tamil in `src/i18n/locales`; missing keys fall back to English |
| Dark and light mode | Class based theme (light, dark, system), persisted, no flash on load |
| Redis caching | Authorisation cache, session revocation, login lockout, overview counts |
| MSSQL | `mssql` driver, parameterised queries, versioned migrations |
| Access token 24 h, refresh token 3 days, smooth renewal | See sections 4 and 5 |
| CommonJS in Node | The backend is native CommonJS (`require` / `module.exports`, no `"type": "module"`) |
| Loggers with date, who and what | `winston` daily rotating files, section 8 |
| Works the same from Postman | Authorisation is enforced by the API, never by the UI. Import `docs/postman/access-control.postman_collection.json` |
| Zod validation | Every request body, query and parameter on the server; every form on the client |
| Working rules and manuals | This file and the two sibling documents |
| CI/CD on GitHub | `.github/workflows/ci.yml` and `cd.yml` |

## 2. Architecture

```mermaid
flowchart LR
  Browser["React app<br/>(Redux slices + React Query)"] -- "Bearer access token<br/>httpOnly refresh cookie" --> API["Express API<br/>(CommonJS)"]
  Postman -- "Bearer access token" --> API
  API --> SQL[("SQL Server")]
  API --> Redis[("Redis")]
  API --> Logs["logs/*.log<br/>(daily rotation)"]
```

Backend layers (each module under `src/modules/<name>/`):

| File | Responsibility |
| --- | --- |
| `<name>.routes.js` | SubRouter: mounts paths, `requireAccess`/`requireAnyAccess` authorisation, binds each path to a controller action |
| `<name>.controller.js` | The only layer that touches `req`/`res`: parse input with zod, call the service, shape the response. Every exported action is wrapped in `controllerHandler`, which logs the failure and forwards it to the error handler |
| `<name>.schemas.js` | zod schemas for input |
| `<name>.service.js` | Business rules, transactions, audit, notifications, cache invalidation |
| `<name>.repository.js` | **All SQL for the module** in one `SQL` block at the top, plus thin functions that run it |

The main router (`src/routes/index.js`) mounts `/health` and the public auth endpoints (login, refresh, MFA verify, logout) with no authentication, then applies `authenticate` exactly once, then mounts every other module's sub-router - authentication is only ever checked for requests made after a successful login. `src/routes/createMasterRouter.js` builds the list/create/update/delete sub-router shared by the master screens (users, roles, departments) from the matching `createMasterController`. HTTP status codes are the named constants in `utils/httpStatus.js` (`HTTP_STATUS.OK`, `CREATED`, `NO_CONTENT`, `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `TOO_MANY_REQUESTS`, `INTERNAL_SERVER_ERROR`, `SERVICE_UNAVAILABLE`, and more), never a bare number.

Cross-cutting code: `config/` (validated environment, constants), `controllers/` (the shared `controllerHandler` wrapper and `createMasterController` factory), `db/` (pool, transactions, pagination helpers), `cache/` (Redis), `logging/`, `middleware/`, `utils/`, `jobs/` (periodic clean-up), `scripts/` (migrate, seed).

Frontend layout (`src/`): `config/`, `lib/` (HTTP client, errors, helpers), `store/` (Redux slices), `hooks/`, `components/ui` (design-system controls), `components/data` (table, CRUD page, forms), `components/layout`, `features/<screen>`, `i18n/`.

State management split: **Redux Toolkit slices** hold session and UI state (`authSlice`, `uiSlice`, `notificationSlice`); **React Query** caches server lists and lookups (it owns infinite loading and invalidation).

## 3. Roles, departments, users and permissions

- A **user** has exactly one department and one role. The pair must exist in `RoleDepartments` (checked on create, and on edit when role or department changes).
- A **role** is granted per screen: `CanRead`, `CanWrite`. Write implies read (enforced by zod and a database `CHECK`). No row means no access.
- The seeded **Admin** role is `IsSystem`: it cannot be renamed, deactivated, deleted or have its access changed, so administrators can never lock themselves out. A user cannot delete or deactivate their own account.
- Deletes are **soft deletes** (`IsDeleted`, `DeletedBy`, `DeletedAt`). Unique indexes are filtered on `IsDeleted = 0`, so a deleted name can be reused.
- Deleting a role, department or mapping that is still used by users returns `409 IN_USE`.
- Permissions are **not** stored in the JWT. They are loaded per request from Redis (5 minute cache, invalidated on every change), so a changed permission or a disabled account applies immediately, even to tokens already issued.

## 4. Authentication and authorisation workflow

```mermaid
sequenceDiagram
  participant C as Client (browser or Postman)
  participant A as API
  participant R as Redis
  participant D as SQL Server
  C->>A: POST /auth/login (username, password)
  A->>R: lockout check
  A->>D: user + bcrypt compare
  A->>D: insert refresh token row (new session family)
  A-->>C: access token (24 h) + refresh cookie (3 days) + profile
  C->>A: any API call with Authorization: Bearer
  A->>A: verify signature, issuer, audience, expiry
  A->>R: session revoked? permissions cached?
  A-->>C: data (+ X-Token-Refresh-Hint when under 1 h left)
  C->>A: POST /auth/refresh (cookie)
  A->>D: rotate: old token revoked, new one issued
  A-->>C: new access token + new refresh cookie
```

**Every protected route** runs `authenticate` (valid, unexpired, not revoked token for an active user with an active role) and then `requireAccess(screen, read|write)`. Both are server side, so Postman, curl and the browser are treated identically. Missing or invalid tokens return `401`, a missing permission returns `403`, validation errors return `400`.

Error responses always have this shape (with the `requestId` you can search for in the logs):

```json
{ "success": false, "error": { "code": "ACCESS_DENIED", "message": "...", "requestId": "..." } }
```

**Smooth renewal of the access token**

1. When a token has less than `ACCESS_TOKEN_REFRESH_HINT_SECONDS` (default 1 h) left, the API adds `X-Token-Refresh-Hint: true`. The browser client then refreshes in the background, so users do not notice.
2. If a token is already expired the API answers `401 TOKEN_EXPIRED`. The client refreshes once and **replays the failed request** transparently.
3. All concurrent refreshes share one request (single flight). Two tabs racing are handled by a short grace window (`REFRESH_REUSE_GRACE_SECONDS`) and a retry, instead of being mistaken for theft.
4. On page reload the access token (kept in memory only) is restored from the refresh cookie.

**Sign out** revokes the whole session: the refresh tokens are revoked in SQL Server and a Redis marker kills the still-valid access token immediately.

**Brute force protection**: five wrong passwords for the same username *and IP* lock that combination for 15 minutes (`LOGIN_*` settings); unknown usernames cost the same time as wrong passwords; an IP rate limiter covers the auth endpoints.

## 5. Refresh token policy (3 days or 7 days)

Your brief mentions both 3 and 7 days, so both are configurable and combined into one sensible policy:

| Setting | Default | Meaning |
| --- | --- | --- |
| `ACCESS_TOKEN_TTL_SECONDS` | `86400` (24 h) | Lifetime of an access token |
| `REFRESH_TOKEN_TTL_DAYS` | `3` | Each refresh token is valid this long and is **rotated** (replaced) on every use. An active user therefore stays signed in |
| `SESSION_MAX_DAYS` | `7` | Hard cap measured from the original login. After this the user must sign in again, however active they are |

- Want a strict 3-day session? Set `SESSION_MAX_DAYS=3`.
- Want a strict 7-day session? Set `REFRESH_TOKEN_TTL_DAYS=7` and `SESSION_MAX_DAYS=7`.
- The server refuses to start when `SESSION_MAX_DAYS < REFRESH_TOKEN_TTL_DAYS`.

How refresh tokens are kept (table `dbo.RefreshTokens`):

- Only a **SHA-256 hash** of each token is stored, never the token. Each login creates a *family* (`FamilyId` = session id); every rotation links old and new token.
- Using an already-rotated token after the grace window means it leaked: the **whole family is revoked** (`REUSE_DETECTED`) and the Redis marker ends the access token too.
- Changing a password, disabling or deleting a user revokes all of their refresh tokens.
- Expired rows are purged in batches every 6 hours (`jobs/maintenance`), keeping one day of history so late replays are still recognised.
- The cookie is `httpOnly`, `SameSite=Strict` (configurable), `Secure` in production and scoped to `/api/v1/auth` so it is never sent to business endpoints.

## 6. Redis usage

| Key | Purpose | TTL |
| --- | --- | --- |
| `authz:user:{id}` | Cached identity of the user | 5 min, deleted on user change |
| `authz:role:{id}` | Cached screen permissions of a role | 5 min, deleted on role or access change |
| `session:revoked:{sessionId}` | Revoked session marker (logout, reuse detected) | access token lifetime |
| `login:failures:*`, `login:lock:*` | Brute force counters | lockout window |
| `overview:summary` | Dashboard counts | 1 min |

Failure behaviour is deliberate: cache reads **fail soft** (fall back to SQL Server), the lockout check **fails open**, but the revocation check **fails closed** (`503`) because accepting a possibly revoked token is a security risk.

## 7. Database and queries

Read [MSSQL_SCHEMA_GUIDE.md](MSSQL_SCHEMA_GUIDE.md). In short: schema changes are numbered migration files applied by `npm run migrate` (checksummed, never edited after applying); every query lives in the `SQL` block of its module's repository and is parameterised with explicit types; list queries use keyset pagination so they stay fast at millions of rows.

## 8. Logging and audit

Files are written to `LOG_DIR` (default `backend/logs`) with daily rotation, gzip and `LOG_RETENTION_DAYS` retention:

| File | Content |
| --- | --- |
| `app-YYYY-MM-DD.log` | Every request and step: JSON lines |
| `error-YYYY-MM-DD.log` | Errors only |
| `audit-YYYY-MM-DD.log` | Business events: who changed what (written after the transaction commits) |

Every line has an ISO UTC `timestamp`, `level`, `message` and, automatically from the request context, `requestId`, `userId`, `username` and `ip`:

```json
{"timestamp":"2026-11-30T07:23:14.566Z","level":"info","message":"USER.CREATE","requestId":"a721b92a-...","userId":1,"username":"admin","ip":"10.0.0.5","entityType":"USER","entityId":42,"newValues":{"username":"jane.doe","roleName":"Auditor"}}
```

Passwords, tokens, cookies and hashes are redacted. Failed logins are written to the audit **file** only (so an attacker cannot fill the database). Database audit rows (`dbo.AuditLogs`) are written in the same transaction as the change, so they cannot be missing or orphaned, and are browsable in the Audit logs screen. Every response carries `X-Request-Id`; quote it to find all related log lines.

## 9. Lazy loading and performance

- Lists return `{ data, meta: { nextCursor, total } }`. The cursor is the last primary key (`WHERE Id < @cursor ORDER BY Id DESC`), so page 5000 is as fast as page 1. `total` is only calculated for the first page. Page size is capped at 100.
- Search is a prefix `LIKE` (index friendly); wildcards in user input are escaped.
- The table renders only the visible rows and requests the next page when the user nears the end. Search is debounced; routes are code split.

## 10. Frontend building blocks

| Piece | Use |
| --- | --- |
| `components/ui` | `Button`, `Input`, `PasswordInput`, `Select`, `Textarea`, `Checkbox`, `Switch`, `Modal`, `ConfirmDialog`, `Popover`, `Tabs`, `SearchInput`, `Badge`, `Alert`, `Toaster`, `Card`, `EmptyState`, `Skeleton`, plus `Stepper`, `Accordion`, `Breadcrumbs`, `Drawer`, `DropdownMenu`, `Tooltip`, `ProgressBar`, `CopyButton`, `ErrorState`, `QueryBoundary`. Form controls accept `label`, `error`, `hint` and work with react-hook-form `register()` |
| `components/data/DataTable` | Virtualised, infinite, responsive table (`hideBelow` hides columns on small screens) |
| `components/data/CrudPage` | Whole master screen: search, filters, table, create/edit modal, delete confirmation, permission handling |
| `useInfiniteList` | Cursor-paginated React Query hook |
| `useErrorMessage`, `useToast` | Translated errors and notifications |
| Design tokens | `bg-surface`, `bg-app`, `text-content`, `text-content-muted`, `border-line` adapt to light/dark in `src/index.css`; change the palette there once |

## 11. API reference

Base path `/api/v1`. Success: `{ "success": true, "data": ..., "meta": ... }`. Lists accept `limit` (1-100), `cursor`, `search`.

| Method and path | Access | Notes |
| --- | --- | --- |
| `GET /health/live`, `GET /health/ready` | public | Process up / database and Redis reachable |
| `POST /auth/login` | public | `{ username, password }`; with MFA it returns a challenge instead of a session |
| `POST /auth/mfa/verify` | public (challenge token) | `{ mfaToken, googleCredential }` or `{ mfaToken, recoveryCode }` |
| `POST /auth/refresh` | refresh cookie or `{ refreshToken }` | Rotates the refresh token |
| `POST /auth/logout` | token optional | Idempotent, revokes the session |
| `GET /auth/me` | signed in | Profile, permissions, menu |
| `GET/POST /users`, `PUT/DELETE /users/:id` | `users` read / write | List filters: `departmentId`, `roleId`, `isActive` |
| `DELETE /users/:id/mfa` | `users` write | Resets the user's MFA enrolment |
| `GET/POST /roles`, `PUT/DELETE /roles/:id`, `GET /roles/options?departmentId=` | `roles` read / write; options: signed in | |
| `GET/POST /departments`, `PUT/DELETE /departments/:id`, `GET /departments/options` | `departments` read / write; options: signed in | |
| `GET/POST /role-departments`, `DELETE /role-departments/:id` | `role-departments` read / write | |
| `GET/PUT /screen-access/roles/:roleId` | `screen-access` read / write | PUT replaces the whole matrix atomically |
| `GET /overview/summary` | `dashboard` or `overview` read | Counts |
| `GET /audit-logs` | `audit-logs` read | Filters: `entityType`, `action`, `performedBy` |
| `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `POST /notifications/read-all` | signed in | Always scoped to the caller |

The list endpoints of users, roles, departments and role-departments also accept read access to the `overview` screen, which shows the same data read-only.

## 12. Configuration

All settings are environment variables validated at startup by `src/config/env` (the process exits with a clear message if anything is wrong; production requires `COOKIE_SECURE=true`). The annotated list is in `backend/.env.dev`. The frontend only needs `VITE_API_BASE_URL` (default `/api/v1`, proxied in development by Vite).

Generate secrets with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`, use different values for the access and refresh secrets, and never commit `.env`.

## 13. Deployment

1. Build images (CD workflow does this on a `vX.Y.Z` tag): `docker build -f backend/Dockerfile -t access-control-api .` and `docker build -f frontend/Dockerfile -t access-control-web .` from the repository root.
2. Run migrations once per release with the backend image: `node src/scripts/migrate.js`. The CD workflow can do this for you (`run_migrations`).
3. Run the web image behind HTTPS. It serves the SPA and proxies `/api` to `API_UPSTREAM` (default `backend:4000`) on the **same origin**, which is what makes the strict refresh cookie work without CORS. Set `TRUST_PROXY=1`, `COOKIE_SECURE=true` and `CORS_ORIGINS` on the API.
4. Several API instances: move the in-memory rate limiter to a shared store (`rate-limit-redis`); everything else already uses Redis or SQL Server.

## 14. How to extend

**Add a master screen** (for example *Locations*):

1. Migration `00N_locations.sql` (table with the standard audit columns) and a row in `dbo.Screens` (new `ScreenKey`, `NameKey`, route) plus a grant to the Admin role (it cannot be edited in the UI).
2. Backend: `modules/locations` with schemas, repository (SQL block), service (transaction + `recordAudit`) and routes with `requireAccess`. Register the router in `routes/index`. Add the key to `SCREEN_KEYS`.
3. Frontend: columns hook, a form (or reuse `NamedEntityForm`), a page that renders `CrudPage`, a lazy route in `routes`, an icon in `components/layout/navIcons`, translations in both locale files, and the key in `SCREEN_KEYS`.

**Add a language**: copy `en.json`, translate, register it in `src/i18n/index` and `LANGUAGES` in `config/constants`.

**Change token lifetimes**: environment variables only (section 5).

## 15. Security decisions in one place

- Passwords: bcrypt (cost 12), policy enforced server side, never logged or returned; the same error and timing for unknown user and wrong password.
- Sign-in: password plus a Google-account second factor (`MFA_ENFORCEMENT`, database mode), bound to the sign-in by a nonce, with single-use recovery codes.
- Tokens: HS256 with pinned algorithm, issuer and audience; separate secrets for access and refresh; refresh tokens hashed at rest, rotated, reuse-detecting; access token only in memory in the browser.
- Transport and headers: `helmet`, strict CORS allow-list, 100 KB body limit, global and auth rate limits; the nginx image sets a strict Content-Security-Policy.
- Data: parameterised SQL only, LIKE wildcards escaped, soft deletes plus audit trail, no personal data in log paths (query strings are not logged).
- Authorisation is checked on the server for every route and re-read from the database/cache on every request.

## 16. Known limits and next steps

- Not yet verified against a live SQL Server and Redis in the authoring environment: run the CI `integration` job or `api-smoke.mjs` first.
- Notifications are polled every 60 seconds; use Server-Sent Events or WebSockets if you need instant delivery.
- Total counts on very large filtered lists cost a `COUNT(*)` on the first page only; drop `total` from a screen if that becomes expensive.
- Passwords can only be reset by an administrator editing the user; add a self-service reset flow when you need one.
- Notifying every user of a role writes one row per user; for roles with very many users move this to a background job.
- `POST` endpoints are not idempotent: a retry after a timeout can only be stopped by the unique constraints (usernames, role and department names, role/department pairs). Add an `Idempotency-Key` header and a small keys table if you add endpoints where duplicates are costly.
