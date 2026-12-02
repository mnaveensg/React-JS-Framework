# Access Control template (JavaScript)

A production-style starter for an access-control application: user, role and department masters, screen-level read/write permissions, audit trail, notifications, JWT sessions, light/dark theme and i18n.

| Package | Stack |
| --- | --- |
| [`frontend`](frontend) | React 19 (JSX), Tailwind CSS 4, Redux Toolkit slices, React Query, i18next |
| [`backend`](backend) | Node.js, Express 5 in plain CommonJS (`require` / `module.exports`, no build step), MSSQL, Redis |

This repository is self-contained. A TypeScript variant with the same API, screens and behaviour lives in the sibling repository `ts-template`. The JavaScript code has no type definitions: data shapes are documented in the manuals' API reference.

```text
js-template/
  backend/                 Express API
  frontend/                React app
  database/migrations/     numbered, versioned SQL (schema + reference data)
  docs/                    manuals, working rules, Postman collection
  .github/                 CI/CD workflows, dependabot, API smoke test
  docker-compose.yml       local SQL Server + Redis
```

> This folder is the Git repository root: GitHub only reads workflows from `.github/` at the root of the repository.

## Documentation

| Document | What it covers |
| --- | --- |
| [docs/PROJECT_MANUAL.md](docs/PROJECT_MANUAL.md) | Everything built so far, architecture, auth workflow, refresh-token policy, API reference, how to extend |
| [docs/RUN_APPLICATION.md](docs/RUN_APPLICATION.md) | **Start here to run it**: the ordered steps and checklist for backend and frontend |
| [docs/WORKING_RULES.md](docs/WORKING_RULES.md) | Rules every change must follow (naming, layering, SQL, security, logging, UI, tests) |
| [docs/MSSQL_SCHEMA_GUIDE.md](docs/MSSQL_SCHEMA_GUIDE.md) | Step by step: create the database, login, schema, tables, migrations, and how to change queries safely |
| [docs/postman](docs/postman/access-control.postman_collection.json) | Postman collection (import it, run *Auth / Login* first) |
| `backend/docs/` | `CODING_GUIDE.md`, `SETUP_STEPS.md`, `API_USER_MANUAL.md`, plus deep dives: `REDIS.md`, `AUTHENTICATION.md`, `AUTHORIZATION.md` |
| `{backend,frontend}/docs/features/` | One document per important feature, and `_TEMPLATE.md` for writing new ones (see its README) |
| `frontend/docs/` | `CODING_GUIDE.md`, `SETUP_STEPS.md`, `USER_MANUAL.md` (end-user guide to the application) |

## Quick start (local)

Requirements: Node.js 20 or newer, Docker (for SQL Server and Redis) or your own instances.

1. Start the dependencies:

   ```bash
   export MSSQL_SA_PASSWORD='Choose-A-Strong-Passw0rd'
   docker compose up -d
   ```

2. Configure and prepare the backend:

   ```bash
   cd backend
   cp .env.dev .env            # fill in DB_*, JWT_* secrets, SEED_ADMIN_*
   npm install
   npm run migrate             # creates tables and reference data
   npm run seed                # creates the first administrator from SEED_ADMIN_*
   npm run dev                 # http://localhost:4000/api/v1/health/live
   ```

   Create a dedicated database and a least-privilege login first. See [docs/MSSQL_SCHEMA_GUIDE.md](docs/MSSQL_SCHEMA_GUIDE.md).

   No SQL Server or Redis available? Set `DB_ENABLED=false` and `REDIS_ENABLED=false` in `.env` to run against a seeded in-memory store (data is lost on restart; never in production).

3. Start the frontend in a second terminal:

   ```bash
   cd frontend
   npm install
   npm run dev                 # http://localhost:5173 (proxies /api to :4000)
   ```

4. Open <http://localhost:5173> and sign in with the seeded administrator.

## Everyday commands

Run inside `backend` or `frontend`:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with reload |
| `npm run lint` | ESLint |
| `npm run format` / `npm run format:check` | Prettier |
| `npm test` | Unit tests (Vitest) |
| `npm run build` | Production build (frontend only; the backend has no build step) |
| `npm run migrate` / `npm run seed` | Backend only: apply SQL migrations / create the admin user |

## Status of verification

- The CI workflow runs format check, lint, unit tests and a production build for both packages, plus an `integration` job that starts SQL Server and Redis, applies the migrations and runs [.github/scripts/api-smoke.mjs](.github/scripts/api-smoke.mjs) against the API. Run it (or the script against your own dev server) before relying on the template.
- Dockerfiles and the CD workflow were written but not built or executed locally.
