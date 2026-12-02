# MSSQL schema guide

How to prepare SQL Server for this project, apply the schema, and change it (and the queries that use it) safely. Everything below uses plain T-SQL, run in SQL Server Management Studio, Azure Data Studio or `sqlcmd`.

## 1. What the project expects

- SQL Server 2016 SP1 or newer (the code uses `OPENJSON`, filtered indexes, `DATETIME2`); SQL Server 2022 is what CI uses.
- One database, default objects in the `dbo` schema, UTC timestamps (`SYSUTCDATETIME()`), case-insensitive collation.
- Two kinds of access: a **migration** login that may change the structure, and a **runtime** login for the API that may only read and write data.

## 2. Create the database

```sql
CREATE DATABASE AccessControl COLLATE SQL_Latin1_General_CP1_CI_AS;
GO
-- Readers do not block writers; strongly recommended for an API with many concurrent users.
ALTER DATABASE AccessControl SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
GO
```

## 3. Create the logins and users (least privilege)

Pick strong, unique passwords and keep them in your secret store, not in source control.

```sql
-- Server level (master)
CREATE LOGIN access_control_migrator WITH PASSWORD = '<strong password 1>', CHECK_POLICY = ON;
CREATE LOGIN access_control_app      WITH PASSWORD = '<strong password 2>', CHECK_POLICY = ON;
GO

USE AccessControl;
GO
CREATE USER access_control_migrator FOR LOGIN access_control_migrator;
CREATE USER access_control_app      FOR LOGIN access_control_app;

-- Migrator: create and alter objects, read and write (the seed migration inserts data).
ALTER ROLE db_ddladmin   ADD MEMBER access_control_migrator;
ALTER ROLE db_datareader ADD MEMBER access_control_migrator;
ALTER ROLE db_datawriter ADD MEMBER access_control_migrator;

-- Runtime API: data only. It can never drop or alter a table, even if the application is compromised.
ALTER ROLE db_datareader ADD MEMBER access_control_app;
ALTER ROLE db_datawriter ADD MEMBER access_control_app;
GO
```

Use `access_control_migrator` in `DB_USER` / `DB_PASSWORD` while running `npm run migrate` and `access_control_app` for the running API. Never use `sa` outside throw-away local containers.

## 4. Create the tables (apply the migrations)

The schema is described by numbered files in `database/migrations`:

| File | Content |
| --- | --- |
| `001_init_schema.sql` | Tables `Departments`, `Roles`, `RoleDepartments`, `Users`, `Screens`, `RoleScreenAccess`, `RefreshTokens`, `AuditLogs`, `Notifications`, with keys, filtered unique indexes and defaults |
| `002_seed_reference_data.sql` | The screens, the system `Admin` role, the `IT` department, their mapping and the Admin role's full access |

Apply them with the runner (from `backend`, with `.env` pointing at your database):

```bash
npm run migrate     # creates dbo.SchemaMigrations on first run, then applies every file not yet applied
npm run seed        # creates the first administrator from SEED_ADMIN_USERNAME / SEED_ADMIN_PASSWORD
```

How the runner behaves:

- Files run in name order, each inside one transaction, and are recorded in `dbo.SchemaMigrations` with a SHA-256 checksum. A failure rolls that file back and stops.
- Re-running is safe: applied files are skipped. If an applied file was **edited**, the runner refuses to continue. Never edit an applied migration; add a new one.
- A line containing only `GO` splits a file into batches (the driver does not understand `GO`).
- `002` is idempotent (`MERGE`, `IF NOT EXISTS`), so re-seeding does not duplicate rows.
- The first admin user is created by `npm run seed`, not by SQL, so no password hash is ever committed.

Manual alternative: run the two files in SSMS in order. Then insert the tracking rows yourself or the runner will try to apply them again (the files are idempotent, so that is harmless).

Check the result:

```sql
SELECT name FROM sys.tables ORDER BY name;
SELECT * FROM dbo.SchemaMigrations;
SELECT ScreenKey, Route FROM dbo.Screens ORDER BY SortOrder;
```

## 5. Using a different schema name instead of `dbo`

Creating a schema in SQL Server means a namespace for tables:

```sql
CREATE SCHEMA access AUTHORIZATION dbo;
GO
```

The migrations and the repository `SQL` blocks reference `dbo.` explicitly (explicit names are faster to resolve and unambiguous). To use `access`, replace `dbo.` with `access.` in `database/migrations/*.sql` **before the first run** and in the `SQL` blocks of `src/modules/**/**.repository.*` and `src/scripts/migrate.*`, then grant the runtime user rights on that schema:

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::access TO access_control_app;
```

Changing the schema of a database that already has data is a data migration: create the new schema, then `ALTER SCHEMA access TRANSFER dbo.TableName;` for each table in a new migration file.

## 6. Writing a new migration

1. Create `database/migrations/003_short_description.sql` (three or more digits, lowercase words, underscores).
2. Make it safe to run once and, where cheap, safe to run twice (`IF COL_LENGTH(...) IS NULL`, `IF OBJECT_ID(...) IS NULL`).
3. Run it on a copy of production data, then `npm run migrate`.

Examples:

```sql
-- Add a column (nullable first; it is a metadata-only change and does not lock a large table)
IF COL_LENGTH('dbo.Users', 'PhoneNumber') IS NULL
    ALTER TABLE dbo.Users ADD PhoneNumber NVARCHAR(30) NULL;

-- Add a master table with the standard audit columns
IF OBJECT_ID(N'dbo.Locations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Locations (
        LocationId   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Locations PRIMARY KEY,
        LocationName NVARCHAR(100) NOT NULL,
        IsActive     BIT NOT NULL CONSTRAINT DF_Locations_IsActive DEFAULT (1),
        IsDeleted    BIT NOT NULL CONSTRAINT DF_Locations_IsDeleted DEFAULT (0),
        CreatedBy    NVARCHAR(100) NOT NULL,
        CreatedAt    DATETIME2(3) NOT NULL CONSTRAINT DF_Locations_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedBy    NVARCHAR(100) NULL,
        UpdatedAt    DATETIME2(3) NULL,
        DeletedBy    NVARCHAR(100) NULL,
        DeletedAt    DATETIME2(3) NULL
    );
    CREATE UNIQUE INDEX UX_Locations_Name ON dbo.Locations (LocationName) WHERE IsDeleted = 0;
END;

-- Register a screen so roles can be granted access to it
IF NOT EXISTS (SELECT 1 FROM dbo.Screens WHERE ScreenKey = N'locations')
    INSERT INTO dbo.Screens (ScreenKey, NameKey, Route, MenuGroup, SortOrder)
    VALUES (N'locations', N'nav.locations', N'/app/locations', N'admin', 90);

-- The Admin (system) role cannot be edited in the UI, so grant it here
INSERT INTO dbo.RoleScreenAccess (RoleId, ScreenId, CanRead, CanWrite, UpdatedBy)
SELECT r.RoleId, s.ScreenId, 1, 1, N'migration'
FROM dbo.Roles r CROSS JOIN dbo.Screens s
WHERE r.IsSystem = 1 AND s.ScreenKey = N'locations'
  AND NOT EXISTS (SELECT 1 FROM dbo.RoleScreenAccess a WHERE a.RoleId = r.RoleId AND a.ScreenId = s.ScreenId);
```

Rules of thumb:

- Rolling back: write a **forward** migration that undoes the change. Take a backup before every production release.
- Backfilling a large table: update in batches (`UPDATE TOP (5000) ... WHERE ...` in a loop) to avoid long locks and a huge transaction log.
- Making a column `NOT NULL` on a populated table: add it nullable, backfill, then `ALTER COLUMN ... NOT NULL` in a later migration.
- Every foreign key column that is filtered or joined on should have an index (see the `IX_Users_*` indexes).
- Store times in UTC (`SYSUTCDATETIME()`); the browser formats them in the viewer's time zone.

## 7. Keeping queries maintainable

You asked how to keep queries manageable when they change later. The rules the project follows:

1. **One place per query.** All SQL for a module is in the `SQL` block at the top of `<module>.repository.*`. Nothing builds SQL in routes or services, and there is no string concatenation with user input.
2. **Parameters only, with explicit types.** Values go through `p.int`, `p.text(value, length)`, `p.bit`, ... so SQL Server can reuse plans, injection is impossible, and index seeks are not broken by implicit conversions.
3. **Aliases are the API contract.** Queries alias columns to camelCase (`u.FullName AS fullName`), so the row object *is* the response shape. Renaming a column in SQL does not leak to the UI as long as the alias stays.
4. **Shared fragments, not copies.** Column lists and filters are template constants (`SELECT_COLUMNS`, `LIST_FILTER`) reused by `list`, `count` and `findById`, so the list and its count never drift apart.
5. **The schema changes only through migrations**, and every migration is reviewed together with the repository change that needs it, in the same pull request.
6. **Queries are covered by the CI integration job** (`api-smoke.mjs` exercises create, search, edit, delete and authorisation against a real SQL Server). Add a step there when you add an endpoint.

Walkthrough: add a *Phone number* to users.

1. Migration `003_users_phone.sql` (`ALTER TABLE dbo.Users ADD PhoneNumber NVARCHAR(30) NULL;`).
2. `users.repository`: add `u.PhoneNumber AS phoneNumber` to `SELECT_COLUMNS`; add the column to `insert` and `update` SQL and to the `p.text(...)` parameters.
3. `users.schemas`: add `phoneNumber` to the zod body; `users.service`: include it in `auditView`.
4. Frontend: add the field to `UserForm`, a column in `useUserColumns`, and the labels in both locale files.
5. Test locally, push; CI applies the migration to an empty database and runs the smoke test.

Why not stored procedures? Inline, parameterised SQL in version control is reviewable in the same pull request as the code that calls it, is covered by the same CI, and needs no separate deployment pipeline. If your DBA team prefers procedures, keep the same repository boundary: only the body of the `SQL` entries and the migration that creates the procedures change.

## 8. Performance checklist (millions of rows)

- Lists use keyset pagination (`WHERE Id < @cursor ORDER BY Id DESC` with `TOP (@limit)`); never `OFFSET` on large tables.
- Search uses a prefix `LIKE 'abc%'`, which can seek an index. A leading wildcard (`'%abc%'`) scans the table; if you need contains-search, add a SQL Server full-text index instead.
- Optional filters use `(@x IS NULL OR col = @x)` with `OPTION (RECOMPILE)` so each call gets a plan for its own parameters.
- Slow statements (over `DB_SLOW_QUERY_MS`, default 500 ms) are logged as `db.slow_query` with the statement text; review the execution plan in SSMS before adding an index.
- Index maintenance and backups are your job: schedule index/statistics maintenance and full + log backups.

## 9. Backups and environments

- Keep separate databases (and logins) per environment; never point development at production.
- Restore a recent production backup to a staging database and run `npm run migrate` there before every production release.
- The `AuditLogs` and `RefreshTokens` tables grow continuously. Refresh tokens are purged automatically; plan an archive policy for audit rows according to your retention rules.
