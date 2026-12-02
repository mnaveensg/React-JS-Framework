# Authorization: what may you do?

Authorization answers *"you are signed in, but are you allowed to do this?"*. It is enforced **by the API on every request**, so Postman, curl and the browser app are treated identically. The browser app only mirrors the rules to hide buttons.

Code: `src/middleware/requireAccess.js`, `src/middleware/authenticate.js`, `src/modules/authz/` (permission loading and cache), `src/modules/screenAccess/` (editing permissions), `src/config/constants.js` (`SCREEN_KEYS`, `ACCESS_LEVELS`). Authentication is in [AUTHENTICATION.md](AUTHENTICATION.md), caching in [REDIS.md](REDIS.md).

## 1. The model

```text
User  --has one-->  Role  --granted per screen-->  Screen (read / write)
User  --belongs to-->  Department  <--mapped to--  Role   (RoleDepartments)
```

| Concept | Table | Notes |
| --- | --- | --- |
| Screen | `dbo.Screens` | A permission target with a stable `ScreenKey` (`users`, `roles`, `departments`, `role-departments`, `screen-access`, `overview`, `audit-logs`, `dashboard`), plus menu label key, route and group |
| Grant | `dbo.RoleScreenAccess` | One row per role and screen: `CanRead`, `CanWrite`. **No row = no access** |
| Rule | CHECK constraint | `CanWrite = 0 OR CanRead = 1`: write always implies read (also enforced by zod) |
| Role | `dbo.Roles` | `IsActive`, `IsSystem` (built-in, protected) |
| Mapping | `dbo.RoleDepartments` | Which roles may be given to users of which department |

Two levels only: **read** (list/view) and **write** (create, edit, delete). Permissions belong to the **role**, never directly to a user.

## 2. How a request is authorised

```text
authenticate  ->  who is it, is the account and role active?   (401 / 403)
requireAccess(screen, level)  ->  does the role grant that level on that screen?   (403)
handler       ->  business rules (protected items, in-use checks, self-protection)   (403 / 409)
```

`requireAccess('users', 'write')` reads `req.auth.permissions.users.write`. `requireAnyAccess([...screens], level)` passes when any listed screen grants the level. Denials are logged as `authz.denied` (`screenKey`, `level`, method, path, user) and return:

```json
{ "success": false, "error": { "code": "ACCESS_DENIED", "message": "Missing write access to users", "requestId": "..." } }
```

Order matters: a router must call `authenticate` first (every router does `router.use(authenticate)`), then `requireAccess` per route. A route without them is a bug; the CI smoke test checks 401 and 403 behaviour.

## 3. Where permissions come from (and why not in the token)

Permissions are **not** in the JWT. On every request `authenticate` loads:

1. the user (`authz:user:{id}` cache, else SQL), and
2. the role's access (`authz:role:{roleId}` cache, else SQL: active screens where `CanRead = 1`).

The role entry contains `isActive`, the list of screens for the menu, and a map `permissions[screenKey] = { read, write }`.

Why: a token lives 24 hours. If permissions were inside it, removing someone's access would not take effect until the token expired. Reading them per request (cached for 5 minutes and invalidated on change) makes changes effective within seconds.

Invalidation: saving screen access, editing/deleting a role -> `authz:role:{id}` removed; editing/deleting a user -> `authz:user:{id}` removed (details in REDIS.md). The sign-in response and `GET /auth/me` return `permissions` and `menu` for the UI.

## 4. Endpoint to screen map

| Endpoint | Requirement |
| --- | --- |
| `GET /users`, `GET /roles`, `GET /departments`, `GET /role-departments` | `read` on the screen **or** on `overview` (the read-only overview shows the same lists) |
| `POST/PUT/DELETE /users`, `/roles`, `/departments`, `/role-departments` | `write` on that screen |
| `GET /roles/options`, `GET /departments/options` | any signed-in user (dropdown data: id and name only) |
| `GET /screen-access/roles/{id}` | `read` on `screen-access` |
| `PUT /screen-access/roles/{id}` | `write` on `screen-access` |
| `GET /overview/summary` | `read` on `dashboard` or `overview` |
| `GET /audit-logs` | `read` on `audit-logs` |
| `GET/PATCH/POST /notifications...` | any signed-in user; every query is limited to the caller's own rows |
| `GET /auth/me` | any signed-in user |
| `GET /health/*`, `POST /auth/login`, `/auth/refresh`, `/auth/logout` | public (they carry their own checks) |

## 5. Protections beyond read/write

These are business rules in the services, so they hold for every client:

| Rule | Where | Result |
| --- | --- | --- |
| System role (`IsSystem`, the seeded Admin) cannot be renamed, deactivated or deleted | `roles.service` | `403 PROTECTED_RESOURCE` |
| Access of a system role cannot be changed | `screenAccess.service` | `403 PROTECTED_RESOURCE` (prevents locking every administrator out) |
| You cannot delete or deactivate **your own** account | `users.service` | `403 PROTECTED_RESOURCE` |
| A user's role must be mapped to their department | `users.service` | `400 ROLE_NOT_MAPPED_TO_DEPARTMENT` |
| Roles, departments and mappings in use cannot be removed | respective services | `409 IN_USE` |
| An inactive role disables everyone holding it | `authenticate` | `403 ACCOUNT_DISABLED` |
| Notifications are scoped to the caller | `notifications.repository` | other users' rows are unreachable |

## 6. Managing access (how it is administered)

All of it is done in the application, by someone with write access on the relevant screens:

1. **Departments** and **Roles** screens: create them.
2. **Role mapping** screen: map roles to departments.
3. **Users** screen: create users with a department and a mapped role.
4. **Screen access** screen: for each role tick Read/Write per screen and save. The save is atomic (the role's rows are replaced in one transaction), is written to the audit log (`SCREEN_ACCESS`, before and after), sends a notification to every active user of the role, and clears the role cache.

Every change to users, roles, departments, mappings and access is audited with who and when (Audit logs screen, `dbo.AuditLogs`, `logs/audit-*.log`).

## 7. Adding a new screen permission

1. Migration: insert a `dbo.Screens` row (`ScreenKey`, `NameKey`, `Route`, `MenuGroup`, `SortOrder`). The key is a contract; never rename it later.
2. Add the key to `SCREEN_KEYS` in `src/config/constants.js`.
3. Protect the new routes with `requireAccess(SCREEN_KEYS.xyz, ACCESS_LEVELS.read | write)`.
4. Grant it. **The Admin role does not get new screens automatically**, and because it is a system role it cannot be edited in the Screen access screen. Add the grant in the same migration:

   ```sql
   INSERT INTO dbo.RoleScreenAccess (RoleId, ScreenId, CanRead, CanWrite, UpdatedBy)
   SELECT r.RoleId, s.ScreenId, 1, 1, N'migration'
   FROM dbo.Roles r CROSS JOIN dbo.Screens s
   WHERE r.IsSystem = 1 AND s.ScreenKey = N'locations'
     AND NOT EXISTS (SELECT 1 FROM dbo.RoleScreenAccess a WHERE a.RoleId = r.RoleId AND a.ScreenId = s.ScreenId);
   ```

   Other roles are granted in the Screen access screen.
5. Frontend: add the key to `SCREEN_KEYS`, a `RequireAccess` route, a menu icon and translations (frontend coding guide).

## 8. Runbook

**What can role X do?**

```sql
SELECT s.ScreenKey, a.CanRead, a.CanWrite
FROM dbo.RoleScreenAccess a JOIN dbo.Screens s ON s.ScreenId = a.ScreenId
WHERE a.RoleId = @roleId ORDER BY s.SortOrder;
```

**Grant by SQL (emergency only; prefer the screen, which audits and notifies)**

```sql
INSERT INTO dbo.RoleScreenAccess (RoleId, ScreenId, CanRead, CanWrite, UpdatedBy)
SELECT @roleId, ScreenId, 1, 1, N'dba-manual' FROM dbo.Screens WHERE ScreenKey = N'users';
```

then `redis-cli DEL authz:role:<roleId>` so it applies at once.

**Locked out of every admin screen**: the Admin role cannot be reduced, so check the user: is the user active, is the user's role Admin, and is the Admin role active (`SELECT RoleName, IsActive FROM dbo.Roles`)? Fix with SQL and clear `authz:user:<id>` / `authz:role:<id>` in Redis.

**A user gets 403 unexpectedly**: read the response `message` (it names screen and level), then check the role's grants (query above) and that the cache is fresh (`redis-cli TTL authz:role:<id>`).

**Who changed access?** Audit logs screen, record type *Screen access*; or `SELECT * FROM dbo.AuditLogs WHERE EntityType = 'SCREEN_ACCESS' ORDER BY AuditId DESC`.

## 9. How to verify

- Unit tests: `tests/requireAccess.test.js` (missing auth, read, write, absent grant, any-of).
- CI integration (`.github/scripts/api-smoke.mjs`): a new role sees no screens and gets 403; granting `dashboard` read takes effect immediately; a read-only user cannot write; deleted users are locked out at once.

## 10. Known limits and ideas

- Permissions are per screen and level only. There is no per-record ownership ("only my own rows") and no field-level permission; add such checks in the service layer when needed.
- One role per user. Multiple roles would change `RoleAccess` to a union of grants.
- `GET /roles/options` and `/departments/options` are open to every signed-in user by design (names only). Tighten with `requireAnyAccess` if names are sensitive in your organisation.
- Cache lag: a failed invalidation is bounded by the 5-minute TTL.
