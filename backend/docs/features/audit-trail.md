# Audit trail

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |
| Frontend | Audit logs screen, "created by / updated by" columns on every master table |

## 1. Summary

Every create, edit and delete of users, roles, departments, role mappings and screen access is recorded with **who** did it, **when**, from which **IP** and request, and (for edits) the values **before and after**. Sign-in and sign-out are recorded too.

## 2. Why

Accountability and investigations ("who removed this role?"), and the requirement to maintain who created, edited and deleted records and when.

## 3. How it works

Three layers, each answering a different question:

| Layer | Answers | Where |
| --- | --- | --- |
| Row columns | Who created / last changed / deleted this row | `CreatedBy/At`, `UpdatedBy/At`, `DeletedBy/At` on every master table (username text, UTC time) |
| `dbo.AuditLogs` | Full history with before/after values | One row per change, written by `recordAudit` **inside the same transaction** as the change |
| `logs/audit-DATE.log` | The same events as a file for log tooling | Written by `recordAudit` **after the transaction commits** (`onCommit`) |

Flow of an edit:

1. The service opens `withTransaction`.
2. It reads the row (`before`), updates it, reads it again (`after`).
3. `recordAudit({ entityType, entityId, action, oldValues, newValues }, tx)` inserts the audit row.
4. On commit the audit file line is written; on rollback neither the row nor the line exists, so the trail never shows changes that did not happen.

The actor comes from the request context (`getActor()`), never from the request body. Scripts run as `system` or `seed-script`.

Deletes are **soft deletes** (`IsDeleted = 1` with `DeletedBy/At`), so the data stays available for investigations.

Failed sign-ins are written to the audit **file only** (`SESSION.LOGIN_FAILED`), not to the table, so an attacker cannot fill the database.

## 4. Where the code is

| Area | File |
| --- | --- |
| Write and list | `src/modules/audit/audit.repository.js` (`recordAudit`, `listAuditLogs`) |
| Read endpoint | `src/modules/audit/audit.routes.js`, `audit.schemas.js` |
| Callers | every `*.service.js` that changes data |
| Constants | `ENTITY_TYPES`, `AUDIT_ACTIONS` in `src/config/constants.js` |
| Transaction hook | `onCommit` in `src/db/database.js` |

## 5. Data (`dbo.AuditLogs`)

`AuditId` (BIGINT, newest first), `EntityType`, `EntityId`, `Action` (`CREATE`, `UPDATE`, `DELETE`, `LOGIN`, `LOGOUT`), `OldValues` / `NewValues` (JSON text, at most 20,000 characters), `PerformedBy`, `PerformedAt` (UTC), `IpAddress`, `RequestId`. Indexes on `(EntityType, AuditId DESC)` and `(PerformedBy, AuditId DESC)`.

Entity types: `USER`, `ROLE`, `DEPARTMENT`, `ROLE_DEPARTMENT`, `SCREEN_ACCESS`, `SESSION`.

## 6. API

`GET /api/v1/audit-logs?entityType=USER&action=UPDATE&performedBy=adm&limit=30&cursor=...`
Requires `read` on `audit-logs`. Cursor paginated (see [cursor-pagination.md](cursor-pagination.md)); `performedBy` is a prefix match.

## 7. Configuration

`LOG_DIR`, `LOG_RETENTION_DAYS` for the audit file. No setting for the table (it is kept until you archive it).

## 8. Security and privacy

- **Never put passwords, hashes or tokens in `oldValues`/`newValues`.** Each service builds a safe `auditView(...)` of the row; for passwords only `passwordChanged: true` is stored.
- Only users with the `audit-logs` screen can read the trail; there is no endpoint to edit or delete entries.
- Personal data (names, email) appears in the values: apply your retention policy.

## 9. Observability

Search the audit file for `entityType`, `performedBy`, or the `requestId` from a response to see the matching app-log lines.

## 10. Testing and verification

`api-smoke.mjs` creates and edits a user and asserts that both the `CREATE` and `UPDATE` entries exist. Manual: change a role in the UI, open Audit logs, click the eye icon.

## 11. Rollout and rollback

Table is created in migration `001_init_schema.sql`. Adding an audited action = call `recordAudit` in the new service inside its transaction.

## 12. Known limits and future work

- The table grows forever: plan archiving/partitioning (by `PerformedAt`) for long-lived systems.
- `OldValues`/`NewValues` are truncated at 20,000 characters.
- Reads of data are not audited, only changes and sessions.
