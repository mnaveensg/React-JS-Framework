# Working rules

The rules every change follows, so the codebase stays readable and consistent when it is copied into twenty other projects. Reviewers check these; CI enforces the mechanical ones (formatting, lint, types, tests).

## 1. Naming

- Names say what the code does and at what scope: `getUserPage` returns a page, `removeUser` deletes one. No `data`, `result`, `temp`, `info`, `handler`, `manager`, `utils` as a name or file name.
- Booleans read as questions: `isActive`, `hasNextPage`, `canWrite`, `shouldRetry`.
- One word per concept everywhere: **user**, **role**, **department**, **screen**, **session**. Do not mix in *account*, *client*, *group*.
- Files are named after their module: `users.routes`, `users.service`, `users.repository`, `users.schemas`; React components in `PascalCase.jsx`, hooks `useThing`, everything else `camelCase`.
- Constants are named and live in `config/constants` (backend and frontend). No magic numbers or strings in logic.

## 2. Structure and layering

- Backend request flow is always **MainRouter -> SubRouter -> Controller -> Service -> Repository**. The main router (`src/routes/index.js`) is the only place that calls `authenticate`, applied once for every route mounted after the public health/login/refresh/logout/MFA endpoints; sub-routers (`x.routes.js`) only mount paths and `requireAccess` authorisation; controllers (`x.controller.js`) are the only place that parses input and touches `req`/`res`, and every controller action is built with `controllerHandler(...)` so failures are always logged before they reach the error handler. Repositories never decide rules; services never touch `req`/`res`.
- Pick the existing pattern when solving a problem that is already solved (look at a sibling module first). If you must deviate, say why in the pull request.
- Frontend: server data goes through React Query (`useInfiniteList`, `useQuery`); session, theme, toasts and notifications go through Redux slices; screens compose `components/ui` and `components/data` parts instead of restyling controls.
- Reuse before writing: master screens use `CrudPage`; tables use `DataTable`; forms use `components/ui` controls; roles/departments share `NamedEntityForm`.
- No circular imports. Configuration is read once, at startup, from `config/env`.

## 3. Database and SQL

- Schema changes only through new numbered migrations. Never edit an applied migration.
- All SQL lives in the `SQL` block of a repository. **Parameters only** (typed with `p.*`); never build SQL by concatenating input. Identifiers that are not constants are not allowed in SQL strings.
- Lists are keyset-paginated with a maximum page size; no unbounded `SELECT`, no `OFFSET` paging on big tables, no `LIKE '%x%'` on large tables.
- Every write that touches more than one row/table runs in `withTransaction`, and the audit row is written in the same transaction.
- Soft delete (`IsDeleted`) for business data; every table carries `CreatedBy/At`, `UpdatedBy/At` (`DeletedBy/At` where deletable). Times are UTC.

## 4. Security

- Validate **every** input at the boundary with zod (body, query, params). Reject, do not "fix", unknown values.
- Authentication (`authenticate`) and authorisation (`requireAccess`) are on every route by design; a new router without them is a bug. The UI hides what a user may not do, but the server is the only authority.
- Never log or return passwords, hashes, tokens, cookies or secrets. The logger redacts common keys; do not rely on it for new secret names.
- No secrets in source control: use `.env` (ignored) and the CI secret store. `.env.dev` has placeholders only.
- Pin dependency versions exactly (`npm install --save-exact`), commit `package-lock.json`, install with `npm ci`.
- Treat the CORS list, cookie flags and token lifetimes as configuration, not code branches (`if production`).

## 5. Errors, logging and observability

- Throw `AppError` (or a zod error) for expected failures with a stable `code`; the central error handler formats the response. Unexpected errors become a generic 500 with a request id.
- Never swallow an error silently: log it with context or rethrow. Cache failures are logged and degrade gracefully; security checks fail closed.
- Use the shared `logger` (`logger.info('user.created', { userId })`): message = `entity.event` in snake or dot case, details as fields. Business changes also call `recordAudit`.
- Long-running calls have timeouts (HTTP client, database request timeout).

## 6. Frontend rules

- All user-visible text goes through `t('...')`; add every key to **both** locale files. Keys from the server (`errors.<CODE>`, `notifications.*`) must exist too.
- Use semantic colour utilities (`bg-surface`, `text-content`, `border-line`); do not hard-code light/dark colours in components.
- Every interactive element is keyboard reachable and labelled (`aria-label` on icon buttons). Test small screens: tables hide secondary columns with `hideBelow`, modals become bottom sheets.
- Large lists must be paged and virtualised. Never fetch "all rows".
- Forms use react-hook-form + zod, show field errors from the server, and disable the submit button while saving.
- Non-component exports (hooks, helpers, constants) live in their own files, not next to components.

## 7. Tests

- Test behaviour, not implementation: inputs and outputs, status codes, permissions. Each test asserts something that can fail.
- New validation rules, permission rules and pure helpers get unit tests (`backend/tests`, `*.test.js` beside frontend helpers).
- New endpoints get a step in `.github/scripts/api-smoke.mjs` (happy path, 401, 403, a conflict or validation case).
- Cover the edges: empty input, boundary values, large collections (think "what happens at 1M rows").

## 8. Git, reviews and definition of done

- Small, focused pull requests with a description of the behaviour change and any migration. No unrelated refactors.
- Commit messages in the imperative: `Add role mapping delete guard`.
- Done means: formatted (`npm run format:check`), linted, tests pass, build passes, translations added, docs updated (this folder), migration included if the schema changed, CI green.
- No `TODO` without an issue link; no commented-out or dead code.
