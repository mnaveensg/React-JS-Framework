# Database migrations

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |

## 1. Summary

The database structure and reference data are changed only by numbered SQL files in `database/migrations/`. A runner applies the ones not yet applied, in order, and remembers them. Every environment ends up identical.

## 2. Why

Hand-run scripts drift between development, test and production. Versioned files reviewed with the code give a history, reproducibility and a safe way to change queries and tables together.

## 3. How it works

```bash
npm run migrate
```

1. Reads `MIGRATIONS_DIR` (default `../database/migrations`) and takes files named `NNN_description.sql` (3+ digits), sorted by name.
2. Creates `dbo.SchemaMigrations` if needed (`MigrationName`, `Checksum`, `AppliedAt`, `AppliedBy`).
3. For each file:
   - already applied and the SHA-256 checksum matches -> skipped;
   - already applied but the file **changed** -> stop with an error (never edit applied files);
   - new -> split on lines containing only `GO`, run every batch in **one transaction**, record it. On any error the transaction rolls back and the runner stops.
4. Logs `migration.applied` / `migration.skipped` / `migration.failed`.

Current files: `001_init_schema.sql` (tables, indexes, constraints), `002_seed_reference_data.sql` (screens, Admin role, IT department, Admin access; idempotent). The first administrator is created by `npm run seed` so no password hash is ever in source control.

## 4. Where the code is

| Area | File |
| --- | --- |
| Runner | `src/scripts/migrate.js` |
| Seed (admin user) | `src/scripts/seed.js` |
| SQL | `database/migrations/*.sql` |

## 5. Configuration

`MIGRATIONS_DIR`, and the database credentials used by the runner. Use a login with DDL rights for migrations and a data-only login for the running API (see `docs/MSSQL_SCHEMA_GUIDE.md`).

## 6. Writing a migration

Rules and examples (add column, add table, register a screen **and grant it to the Admin role**, batching large updates) are in `docs/MSSQL_SCHEMA_GUIDE.md` section 6. Short version: new file, next number, idempotent where cheap, test on a copy of real data, deploy with the code that needs it.

## 7. Rollout and rollback

- Run `migrate` before starting the new version of the API (the CD workflow can do it).
- There is no automatic "down". Roll back with a new forward migration and a database backup taken before the release.

## 8. Security

The runner is the only thing that should hold DDL permissions; the API's runtime login cannot drop or alter tables.

## 9. Testing and verification

CI applies the migrations to an empty SQL Server container and then runs the API smoke test against that schema. Locally: `SELECT * FROM dbo.SchemaMigrations`.

## 10. Known limits

- A failed non-transactional statement (for example some `ALTER DATABASE`) cannot be rolled back; keep such statements out of migrations.
- Migrations that must run in a different order on different databases are not supported; keep one linear history.
