# Backend coding guide (JavaScript)

A guide for developers working in `backend`: how the code is organised, how a request flows through it, the conventions to follow, and copy-ready recipes for the most common changes. Rules that apply to the whole project are in [../../../docs/WORKING_RULES.md](../../docs/WORKING_RULES.md).

## 1. The mental model

- The API is **Express 5** in plain **JavaScript, CommonJS**: `const x = require('...')` and `module.exports = { ... }`. There is no build step; `src/` is what runs.
- Every feature is a **module** under `src/modules/<name>/` with five files: routes, controller, schemas, service, repository.
- Requests flow **MainRouter -> SubRouter -> Controller -> Service -> Repository**. The main router (`src/routes/index.js`) is the only place that authenticates; sub-routers (`x.routes.js`) only mount paths and authorisation; controllers (`x.controller.js`) are the only place that touches `req`/`res`.
- SQL Server is accessed with the `mssql` driver through three helpers (`query`, `execute`, `withTransaction`). Redis (`ioredis`) is used for caching, session revocation and login lockout.
- Everything an operator can tune is an **environment variable**, validated once at startup.
- There are no type definitions in this project. Data shapes are documented here and in the [API manual](API_USER_MANUAL.md); use `// JSDoc` comments for anything non-obvious.

## 2. Folder map

| Path | What lives there |
| --- | --- |
| `src/server.js` | Process entry: connects SQL Server and Redis, starts HTTP, handles graceful shutdown |
| `src/app.js` | Builds the Express app: security headers, CORS, rate limit, body parsing, logging, routes, error handler |
| `src/routes/index.js` | The **main router**: mounts `/health` and the public auth routes with no authentication, then applies `authenticate` once, then mounts every protected sub-router |
| `src/routes/createMasterRouter.js` | Builds the list/create/update/delete sub-router shared by the master screens (users, roles, departments) |
| `src/controllers/controllerHandler.js` | Wraps a controller action in try/catch, logs the failure with `logger.error`, then forwards it to the error handler |
| `src/controllers/createMasterController.js` | The list/create/update/delete controller actions shared by the master screens |
| `src/config/env.js` | Zod-validated environment (`env`). The process exits on invalid configuration |
| `src/config/constants.js` | Named constants: screen keys, entity types, audit actions, cache TTLs, page sizes |
| `src/db/database.js` | Connection pool, typed parameters `p.*`, `query`, `execute`, `withTransaction`, `onCommit` |
| `src/db/pagination.js` | Cursor-paging zod schemas, `toPage`, `idParamSchema` |
| `src/db/errors.js` | Maps SQL Server error numbers (duplicate key, foreign key) to API errors |
| `src/cache/redis.js` | Redis client, `cacheKeys`, `cacheGetJson`, `cacheSetJson`, `cacheDelete` |
| `src/logging/` | `logger.js` (winston files), `requestContext.js` (who is acting, per request) |
| `src/middleware/` | `authenticate`, `requireAccess`, `errorHandler`, `rateLimiters`, `requestLogging` |
| `src/utils/` | `AppError`, `httpStatus` (named `HTTP_STATUS` codes), `response` helpers, `password`, `tokens` (JWT), `text` (hashing, LIKE escaping) |
| `src/modules/*` | The features (see section 4) |
| `src/jobs/maintenance.js` | Periodic purge of expired refresh tokens and old notifications |
| `src/scripts/` | `migrate.js` (apply SQL migrations) and `seed.js` (first admin) |
| `tests/` | Vitest unit tests |

## 3. How one request flows

```text
HTTP request
 -> assignRequestId          (X-Request-Id)
 -> helmet, cors, rate limit, express.json, cookie-parser
 -> requestContext           (async context: requestId, ip, later userId/username)
 -> httpLogger               (logs method, path, status, duration, user when finished)
 -> MAIN ROUTER (src/routes/index.js)
      /health, /auth/login, /auth/refresh, /auth/mfa/verify, /auth/logout  -> no authentication (public)
      authenticate                                                        -> everything from here on requires a session
      SUB-ROUTER (x.routes.js): path + requireAccess(screen, level)
           -> CONTROLLER (x.controller.js, wrapped in controllerHandler): zod.parse(input) -> service -> sendSuccess(...)
 -> errorHandler             (AppError / ZodError / unknown -> JSON error with requestId)
```

Two things happen automatically and must not be bypassed:

1. **Authentication** (`authenticate`) runs once in the main router for every route mounted after it. It verifies the bearer token, checks the session is not revoked in Redis, loads the user and role (cached) and sets `req.auth`. Routes that are reachable *before* a session exists (health checks, login, refresh, MFA verification, logout) are mounted before `authenticate` and never see it.
2. **Authorisation** (`requireAccess`) is a sub-router concern: it compares the role's permission for a screen with the required `read`/`write` level.

Controllers are the only layer allowed to touch `req`/`res`; routes, services and repositories never do. Every controller action is built with `controllerHandler('<module>.<action>', handler)`, which logs the failure (`logger.error`) with the action name, method and path before handing it to the central error handler - see section 6.

## 4. Module anatomy (use `departments` as the reference)

| File | Allowed to | Must not |
| --- | --- | --- |
| `x.routes.js` | Mount `requireAccess`/`requireAnyAccess` and bind each path to a controller action | Parse input, call a service, touch `req`/`res`, or call `authenticate` (the main router already did) |
| `x.controller.js` | Parse input with zod, call the service, return `sendSuccess` / `sendNoContent`; every exported action wrapped in `controllerHandler` | Contain SQL or business rules |
| `x.schemas.js` | Define zod schemas | Import services or the database |
| `x.service.js` | Business rules, transactions, `recordAudit`, notifications, cache invalidation, logging | Read `req`/`res` |
| `x.repository.js` | Hold every SQL string of the module (the `SQL` block) and run it | Decide business rules |

Reading order for a newcomer: `server.js` -> `app.js` -> `routes/index.js` -> `modules/departments/*` -> `modules/auth/*` -> `middleware/authenticate.js`.

## 5. Conventions you will see everywhere

**Modules.** CommonJS. Imports at the top, one `module.exports = { ... }` at the bottom listing what the file exposes. Relative paths without extension (`require('../../db/database')`). Do not mix `import` and `require` in `src/` (only `tests/` uses `import`, see section 7). Avoid circular `require`s: a cycle yields half-filled exports.

**SQL.** Parameters only, typed with `p.*`; column aliases are camelCase so a row *is* the response object:

```js
const SQL = {
  findById: `SELECT d.DepartmentId AS id, d.DepartmentName AS name FROM dbo.Departments d WHERE d.DepartmentId = @id AND d.IsDeleted = 0`,
};

const findDepartmentById = async (id, tx) => {
  const rows = await query(SQL.findById, { id: p.int(id) }, tx);
  return rows[0] ?? null;
};
```

Parameter helpers: `p.int`, `p.bigint` (ids as strings), `p.bit`, `p.text(value, maxLength)`, `p.textMax`, `p.char`, `p.guid`, `p.dateTime`. Pass `null` for "no value". `tx` is optional: pass the transaction object to join it.

**Transactions and audit.** Any change goes through `withTransaction`; the audit row is written inside it. Side effects that must only happen after a successful commit (cache invalidation, audit file line) use `onCommit`:

```js
return withTransaction(async (tx) => {
  const before = await findRoleById(id, tx);
  if (!before) throw AppError.notFound('Role not found');
  await updateRole(id, input, actor, tx);
  const after = await findRoleById(id, tx);
  await recordAudit({ entityType: ENTITY_TYPES.role, entityId: id, action: AUDIT_ACTIONS.update, oldValues: before, newValues: after }, tx);
  onCommit(tx, () => invalidateRoleCache(id));
  return after;
});
```

**Errors.** Throw `AppError` for expected failures. Each has a stable `code` that the frontend translates, and a status built from the named constants in `utils/httpStatus.js` (`HTTP_STATUS.OK`, `CREATED`, `ACCEPTED`, `NO_CONTENT`, `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `PAYLOAD_TOO_LARGE`, `UNPROCESSABLE_ENTITY`, `TOO_MANY_REQUESTS`, `INTERNAL_SERVER_ERROR`, `SERVICE_UNAVAILABLE`) - never a bare number:

| Factory | Status | Typical use |
| --- | --- | --- |
| `AppError.badRequest(msg, code)` | `HTTP_STATUS.BAD_REQUEST` (400) | Business rule violated by input |
| `AppError.unauthorized(msg, code)` | `HTTP_STATUS.UNAUTHORIZED` (401) | Missing/invalid/expired token |
| `AppError.forbidden(msg, code)` | `HTTP_STATUS.FORBIDDEN` (403) | No permission, protected resource |
| `AppError.notFound(msg)` | `HTTP_STATUS.NOT_FOUND` (404) | Row does not exist |
| `AppError.conflict(msg, code)` | `HTTP_STATUS.CONFLICT` (409) | Duplicate, item still in use |
| `AppError.tooManyRequests()` | `HTTP_STATUS.TOO_MANY_REQUESTS` (429) | Rate limit, lockout |
| `AppError.unavailable()` | `HTTP_STATUS.SERVICE_UNAVAILABLE` (503) | Dependency down (fail-closed) |

For duplicate keys catch around the transaction and rethrow with `throw toDuplicateError(error, 'message')`.

**Who is acting.** `getActor()` returns `{ userId, username }` from the request context (`system` in scripts). Use it for `CreatedBy`/`UpdatedBy`; never accept the actor from the request body.

**Logging and controller errors.** `logger.info('user.created', { userId })`. The message is `entity.event`; details are fields. Request id, user and IP are added automatically. Do not log secrets. Every controller action is created with `controllerHandler('<module>.<action>', handler)` (see `src/controllers/controllerHandler.js`): it wraps the handler in try/catch, logs the failure as `controller.<module>.<action>_failed` with the method, path and error, then forwards it to `errorHandler` so the response shape does not change. A local ESLint rule, `local/require-controller-error-handling` (applied to every `*.controller.js` file), fails the build if a controller action is exported without either `controllerHandler(...)` or its own try/catch that calls `logger.error(...)`.

**Caching.** Keys are only built in `cacheKeys`. After changing a user call `invalidateUserCache(id)`; after changing a role or its screen access call `invalidateRoleCache(id)`, both inside `onCommit`.

**Pagination.** Fetch `limit + 1` rows, then `toPage(rows, limit, total)`. Filter with `(@x IS NULL OR col = @x)` plus `OPTION (RECOMPILE)`. Search is a prefix `LIKE` built with `toPrefixPattern`.

## 6. Recipes

### 6.1 Add an endpoint to an existing module

1. Add the SQL to the module's `SQL` block and a repository function.
2. Add the rule to the service (transaction + audit if it writes).
3. Add a controller action in `x.controller.js` with `controllerHandler('<module>.<action>', ...)`: parse input with zod, call the service, respond with `sendSuccess`/`sendNoContent`.
4. Bind the path to that action in `x.routes.js` with `requireAccess(screen, read|write)`. Do not call `authenticate` here - the main router already did.
5. Add a step to `.github/scripts/api-smoke.mjs` and a unit test if there is a new rule.

### 6.2 Add a new module (example: locations)

1. **Migration** `database/migrations/003_locations.sql` (table with the standard audit columns, a `dbo.Screens` row). See [../../../docs/MSSQL_SCHEMA_GUIDE.md](../../docs/MSSQL_SCHEMA_GUIDE.md).
2. **Constants**: add `locations: 'locations'` to `SCREEN_KEYS` and `location: 'LOCATION'` to `ENTITY_TYPES` in `config/constants.js`.
3. **Schemas** `modules/locations/locations.schemas.js`:

   ```js
   const { z } = require('zod');
   const { intPageQuerySchema } = require('../../db/pagination');

   const locationBodySchema = z.object({
     name: z.string().trim().min(2).max(100),
     isActive: z.boolean().default(true),
   });
   const listLocationsQuerySchema = intPageQuerySchema;

   module.exports = { locationBodySchema, listLocationsQuerySchema };
   ```

4. **Repository**: copy `departments.repository.js`, rename the table and columns; keep the `SELECT_COLUMNS`/`LIST_FILTER` fragments so `list`, `count` and `findById` stay in step.
5. **Service**: copy `departments.service.js` (create/edit/remove with `withTransaction`, `recordAudit`, `toDuplicateError`).
6. **Routes**, built on the shared master router (same list/create/update/delete shape as users, roles and departments):

   ```js
   // modules/locations/locations.routes.js
   const locationsRouter = createMasterRouter({
     name: 'locations',
     screen: SCREEN_KEYS.locations,
     listQuerySchema: listLocationsQuerySchema,
     bodySchema: locationBodySchema,
     getPage: getLocationPage,
     create: createLocation,
     edit: editLocation,
     remove: removeLocation,
   });

   module.exports = { locationsRouter };
   ```

   Add a `locations.controller.js` only for endpoints `createMasterRouter` does not cover (for example a `/options` dropdown, following `departments.controller.js`).
7. **Register** in `routes/index.js`, after the `apiRouter.use(authenticate)` line (anything before it is reachable without a session): `apiRouter.use('/locations', locationsRouter);`
8. Grant access to a role in the Screen access screen (or in the seed migration for the Admin role).

### 6.3 Add a column to an existing table

New migration (`ALTER TABLE`), then update that module's `SELECT_COLUMNS`, `insert` and `update` SQL, the zod schema, `auditView` in the service, and the frontend form/columns. Walkthrough: [../../../docs/MSSQL_SCHEMA_GUIDE.md](../../docs/MSSQL_SCHEMA_GUIDE.md) section 7.

### 6.4 Add an environment variable

Add it to the schema in `config/env.js` (with a default or as required), read it as `env.NAME`, and document it in `.env.dev`. Never read `process.env` anywhere else.

### 6.5 Send a notification

```js
await notifyUser(userId, { type: NOTIFICATION_TYPES.info, titleKey: 'notifications.x.title', messageKey: 'notifications.x.message', params: { by: actor } }, tx);
```

Use `notifyRole(roleId, ...)` for everybody holding a role. The keys must exist in both frontend locale files.

### 6.6 Protect a route by more than one screen

`requireAnyAccess([SCREEN_KEYS.users, SCREEN_KEYS.overview], ACCESS_LEVELS.read)` lets either screen's readers in (used for list endpoints shown on the overview screen).

## 7. Testing

- Run: `npm test` (Vitest). Files are in `tests/*.test.js`; `vitest.config.mjs` supplies dummy environment values, so no database or Redis is needed.
- **Important:** the source is CommonJS but Vitest runs test files as ES modules. Tests therefore load source files with `createRequire`, so Node's own module cache is shared (otherwise a class such as `AppError` exists twice and `instanceof` fails):

  ```js
  import { createRequire } from 'node:module';
  const require = createRequire(import.meta.url);
  const { AppError } = require('../src/utils/AppError');
  ```

- Write tests for pure rules. Anything touching SQL is covered by the CI integration job (`.github/scripts/api-smoke.mjs`).
- Quality gates before a pull request: `npm run format:check && npm run lint && npm test`.

## 8. Debugging

| Symptom | Likely cause and fix |
| --- | --- |
| Server exits at start with `Invalid environment configuration` | A variable is missing/invalid; the message lists each one |
| `503 SERVICE_UNAVAILABLE` on every call | Redis unreachable (revocation check fails closed). Check `REDIS_URL` |
| `401 TOKEN_EXPIRED` | Normal after 24 h; call `/auth/refresh` |
| `401 SESSION_REVOKED` | Signed out, session stolen, or user deleted/disabled |
| `403 ACCESS_DENIED` | Role has no `read`/`write` on that screen; edit it in Screen access |
| `409 IN_USE` | Item still referenced (users in a role/department, users in a mapping) |
| `400 VALIDATION_ERROR` | See `error.details[]` for the failing fields |
| `TypeError: x is not a function` right after adding a file | Forgot to add the name to `module.exports`, or a circular `require` |
| Slow request | Search the app log for `db.slow_query` (statement text and duration) |
| Cannot find what happened | Take the `requestId` from the response and search the `logs/` files for it |

Log files (daily): `logs/app-*.log`, `logs/error-*.log`, `logs/audit-*.log`. In development, logs also print to the console. For a debugger run `node --inspect src/server.js`.

## 9. JavaScript specifics

- No compiler checks types: validate input with zod at the boundary and keep functions small. Add JSDoc (`@param`, `@returns`) to shared helpers so editors can still help.
- `package.json` has no `"type"` field; keep it that way so `.js` files stay CommonJS.
- `npm run dev` uses `node --watch` (Node 20+), production uses `node src/server.js`.
- Prefer `const` arrow functions and destructured `require`s, as the existing files do; ESLint (`npm run lint`) enforces the rest.

## Related documents

- [REDIS.md](REDIS.md): what Redis stores, invalidation, failure behaviour, operations
- [AUTHENTICATION.md](AUTHENTICATION.md): sign-in, tokens, refresh rotation, sessions, lockout, runbook
- [AUTHORIZATION.md](AUTHORIZATION.md): roles, screen permissions, enforcement, runbook
- [features/](features/README.md): one document per important feature, and the template for new ones
