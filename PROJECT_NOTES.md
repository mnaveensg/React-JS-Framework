# Project notes — middleware and working logic (js-template)

Working summary for this template. The authoritative rules remain [docs/WORKING_RULES.md](docs/WORKING_RULES.md) and [docs/PROJECT_MANUAL.md](docs/PROJECT_MANUAL.md) — this file is a condensed review plus the findings from the last pass.

## 1. Verification done in this pass

| Check | Result |
| --- | --- |
| `backend`: `npm run lint` | ✅ |
| `backend`: `npm test` | ✅ 47/47 |
| `backend`: build | n/a (plain JS, runs via `node src/server.js`) |
| `frontend`: `npm run lint` | ✅ |
| `frontend`: `npm run build` | ✅ |

No `TODO`/`FIXME`/`XXX`/`HACK` markers in source (only false positives in `package-lock.json` hashes and the rule text itself).

**Blocker found and fixed:** `backend/src/middleware/authenticate.js` swallowed the specific token-verification error (`TOKEN_EXPIRED`, `TOKEN_MISSING`, etc.) and replaced it with a generic `TOKEN_INVALID`. This broke the frontend's silent-refresh flow in `frontend/src/lib/http.js`, which only auto-refreshes on `TOKEN_EXPIRED` — every expired token would have forced a full re-login instead of a silent refresh. The `ts-template` equivalent already rethrew the original error. Fixed by rethrowing the original error in the `catch` block instead of normalising it; re-ran tests after the fix, still 47/47 passing.

## 2. Backend middleware (applied in `src/app.js`, in this order)

1. **`assignRequestId`** — first, always. Reuses an incoming `X-Request-Id` only if it matches `^[A-Za-z0-9-]{8,64}$`; otherwise generates a UUID. Sets `res.locals.requestId` and the response header so every later middleware/error path has it, even malformed-JSON/rate-limit failures.
2. **`helmet()`** — security headers.
3. Inline `Cache-Control: no-store` — tokens/profiles must never be cached by browser or proxy.
4. **`cors`** — allow-list from `env.CORS_ORIGINS`, `credentials: true` (cookie-based refresh), explicit method/header allow-list.
5. **`globalLimiter`** (`middleware/rateLimiters.js`) — in-memory per-instance window (`RATE_LIMIT_GLOBAL_PER_MINUTE`). Swap to `rate-limit-redis` before running more than one instance.
6. `express.json({ limit: '100kb' })` — body size capped; oversized payloads become `413 PAYLOAD_TOO_LARGE` via the error handler.
7. `cookieParser()`.
8. **`requestContext`** — wraps the rest of the pipeline in `AsyncLocalStorage` (`requestId`, `ip`). Must run *after* body parsing because async context can be lost across the body stream.
9. **`httpLogger`** — logs one line per finished response (`http.request`) with method, path (no query string — may carry PII), status, duration, and the user from context once `authenticate` has run.
10. `apiRouter` (mounted at `API_PREFIX` = `/api/v1`).
11. **`notFoundHandler`** — turns an unmatched route into `AppError.notFound`.
12. **`errorHandler`** — last; 4-arg Express error middleware. Must stay last.

### Route-level middleware (`src/routes/index.js`)

- `/health` and `/auth` (login, refresh, MFA verify, logout) are public — mounted **before** `authenticate`.
- `authenticate` is applied exactly once (`apiRouter.use(authenticate)`), after which every other module router is mounted. A new router that bypasses this by being mounted before that line is a bug.
- Inside each module's `x.routes.js`, `requireAccess(screenKey, 'read'|'write')` or `requireAnyAccess([...])` gates individual paths.

### `authenticate` — what it checks, in order

1. Reads `Authorization: Bearer <token>`; missing/blank → `401 TOKEN_MISSING`.
2. `verifyAccessToken` — signature (HS256, pinned), issuer, audience, expiry, shape of claims (`sub`, `jti`, `sid`, `username`). Failure surfaces its specific code (`TOKEN_EXPIRED`, `TOKEN_INVALID`) — **never flatten this to a generic code**, the frontend's silent-refresh depends on `TOKEN_EXPIRED` specifically. *(This is the rule that was being broken — see §1.)*
3. Session revocation check — fail **closed**: if Redis is unreachable, the request is refused (`503`) rather than risk accepting a revoked session. In `DB_ENABLED=false` mode, only the in-memory revoked-session set is checked.
4. `getAuthUser` — current role/active flag from DB/Redis cache (never from the JWT), so a disabled account or role change applies to already-issued tokens immediately. Cache failure here is also fail-unavailable (`503`), not fail-open.
5. `getRoleAccess` — role's screen permissions + active flag, same cache semantics.
6. If account or role is inactive → `403 ACCOUNT_DISABLED`.
7. Populates `req.auth = { user, sessionId, tokenId, permissions, access, accessTokenExpiresAt }` and `setContextUser` for logging.
8. If the token has less than `ACCESS_TOKEN_REFRESH_HINT_SECONDS` left, sets `X-Token-Refresh-Hint: true` so the client refreshes in the background before the token actually expires.

### `requireAccess` / `requireAnyAccess`

- Reads `req.auth.permissions` (set by `authenticate`, which **must** run first). Missing `req.auth` → `401` (defensive — should not happen given the router order). Missing screen grant → `403 ACCESS_DENIED`, logged as `authz.denied`.
- `requireAccess(screenKey, level)` is `requireAnyAccess([screenKey], level)`.

### `errorHandler`

- Must stay the last `app.use`. Order of checks: `headersSent` (log + end, don't double-send) → `ZodError` → `400 VALIDATION_ERROR` with per-field issues → `AppError` → its own `statusCode`/`code` (5xx also logged) → body-parser style error with a numeric `status` (4xx) → anything else → generic `500 INTERNAL_ERROR` with the request id for support. Every response shape is `{ success: false, error: { code, message, details?, requestId } }`.

### `rateLimiters`

- `globalLimiter` (per minute) wraps the whole API; `authLimiter` (per 15 min) is applied additionally to the `/auth` public router for brute-force protection. Both funnel into `AppError.tooManyRequests()` through `next(error)`, not a bespoke response — keeps the error shape consistent.

### `requestLogging`

- `assignRequestId`, `requestContext`, `httpLogger` — see pipeline above. `httpLogger` captures the context **before** registering the `res.on('finish', ...)` callback, because the callback runs outside the async-local-storage scope.

## 3. Backend request flow (must follow for any new module)

```
MainRouter (routes/index) -> authenticate (once) -> SubRouter (x.routes) -> requireAccess
  -> Controller (x.controller, wrapped in controllerHandler) -> Service (x.service) -> Repository (x.repository)
```

- Controllers are the only layer touching `req`/`res`, parse input with zod, and every action is wrapped in `controllerHandler` so a thrown error is logged once and forwarded to `errorHandler`.
- Services hold business rules, transactions (`withTransaction`), audit (`recordAudit`), cache invalidation. Services never touch `req`/`res`.
- Repositories hold **all** SQL for the module in one `SQL` block, parameterised only (`p.*` typed params) — never string-concatenated identifiers or values.
- Mirror an existing module when adding a new one (`modules/<name>/{routes,controller,schemas,service,repository}`); don't invent a new layering.

## 4. Frontend "middleware" equivalent (`frontend/src/lib/http.js`)

- Two axios instances: `authClient` (no interceptors — used only for login/refresh/logout so a failing refresh can't recursively trigger another refresh) and `http` (bearer token attached by request interceptor, response interceptor handles renewal).
- Response interceptor behaviour:
  - `X-Token-Refresh-Hint: true` on a successful response → fire-and-forget background `refreshSession()`.
  - `401 TOKEN_EXPIRED` on a request not yet retried → `refreshSession()` then replay the original request once (`_retried` flag prevents loops).
  - `refreshSession()` is single-flight (`inflightRefresh`) so concurrent 401s/hints share one network call; a `REFRESH_TOKEN_ROTATED` response during refresh is retried up to `MAX_ROTATION_RETRIES` with a short delay (another tab already rotated the cookie).
  - Any of `TOKEN_INVALID` / `TOKEN_MISSING` / `SESSION_REVOKED` at `401`, or a failed refresh, calls `handlers.onSessionExpired()` (wired to the Redux auth slice at startup via `configureSessionHandlers`, avoiding an import cycle).

## 5. Session/auth lifecycle

- Access token: 24h, kept in memory only (`tokenStore`), never persisted to `localStorage`/`sessionStorage`.
- Refresh token: httpOnly, `SameSite=Strict`, `Secure` in production, cookie path scoped to `/api/v1/auth` only; rotated on every use; reuse of an already-rotated token revokes the whole session family (`REUSE_DETECTED`).
- `SESSION_MAX_DAYS` is a hard cap from original login regardless of activity; server refuses to start if it's less than `REFRESH_TOKEN_TTL_DAYS`.
- Permissions are **never** in the JWT — always re-read per request from Redis/DB, so a revoked/edited role takes effect immediately even on already-issued tokens.
- Logout revokes the whole session: refresh tokens revoked in SQL + Redis marker kills the still-valid access token immediately.

## 6. Must-do checklist for any change (from `docs/WORKING_RULES.md`)

- **Naming**: scope-accurate names; no `data/result/temp/info/handler/manager/utils`; booleans read as questions; one vocabulary word per concept (`user`, not `account`/`client`).
- **Layering**: don't skip or reorder MainRouter → SubRouter → Controller → Service → Repository. Look at a sibling module before inventing a new pattern.
- **SQL**: parameters only, no concatenation; keyset pagination, capped page size; multi-row writes in `withTransaction` with the audit row in the same transaction; soft delete + audit columns on every business table.
- **Security**: validate every input at the boundary with zod; `authenticate` + `requireAccess` on every protected route (a router without them is a bug, not an exception); never log/return secrets; no secrets in source; exact-pinned dependency versions + `npm ci`; CORS/cookie flags/TTLs are config, not `if (prod)` branches.
- **Errors/logging**: throw `AppError`/zod error for expected failures; never swallow silently; cache failures degrade gracefully but security checks fail closed; `logger.info('entity.event', { fields })` naming; business changes also call `recordAudit`.
- **Frontend**: all text through `t('...')` in both locale files; semantic colour tokens only; keyboard reachable + labelled controls; paginate/virtualise large lists, never "fetch all"; react-hook-form + zod forms with server error surfacing.
- **Tests**: behaviour not implementation; new validation/permission/pure-helper logic gets a unit test; new endpoints get a smoke-test step; cover edges (empty, boundary, large collections).
- **Definition of done**: formatted, linted, tests pass, build passes, translations added, docs updated, migration included if schema changed, CI green, no bare `TODO`, no dead/commented-out code.

## 7. Known, accepted limits (not blockers — documented trade-offs in `docs/PROJECT_MANUAL.md` §16)

- Single-instance rate limiter (needs `rate-limit-redis` for horizontal scaling).
- Notifications are polled (60s), not pushed.
- `COUNT(*)` total is computed on first page only; drop `meta.total` for a screen if that becomes expensive at scale.
- No self-service password reset (admin-only).
- `POST` endpoints are not idempotent beyond unique constraints — add an `Idempotency-Key` + keys table if a new endpoint needs it.

## 8. Where to look for more detail

- [docs/WORKING_RULES.md](docs/WORKING_RULES.md) — the authoritative rules.
- [docs/PROJECT_MANUAL.md](docs/PROJECT_MANUAL.md) — architecture, API reference, auth sequence diagrams, Redis keys, deployment.
- [docs/MSSQL_SCHEMA_GUIDE.md](docs/MSSQL_SCHEMA_GUIDE.md) — schema/migration rules.
