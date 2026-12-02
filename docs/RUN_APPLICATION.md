# Running the application

Everything that has to be true for the application to run, in the order to do it. It covers the two packages of this project: the **backend** and the **frontend** (JavaScript).

Quick map:

| Step | What |
| --- | --- |
| 1 | Install the tools |
| 2 | Start SQL Server and Redis |
| 3 | Create the database and logins |
| 4 | Configure the backend `.env` |
| 5 | Install, migrate, seed the backend |
| 6 | Start the backend |
| 7 | Install and start the frontend |
| 8 | Sign in and check |

## 1. Install the tools

| Tool | Version | Check |
| --- | --- | --- |
| Node.js | 20 or newer | `node -v` |
| npm | 10 or newer | `npm -v` |
| SQL Server | 2016 SP1 or newer, TCP/IP enabled on port 1433 | `SELECT @@VERSION;` |
| Redis | 6 or newer | `redis-cli ping` -> `PONG` |
| Docker (optional) | to start SQL Server and Redis for you | `docker --version` |

## 2. Start SQL Server and Redis

Already have both? Note their host, port and credentials and go to step 3.

Otherwise, from the repository root (Docker Desktop must be running):

```bash
export MSSQL_SA_PASSWORD='Choose-A-Strong-Passw0rd'     # PowerShell: $env:MSSQL_SA_PASSWORD='Choose-A-Strong-Passw0rd'
docker compose up -d
docker compose ps                                        # both services running
```

## 2a. Optional: run without SQL Server or Redis (development switches)

Two boolean settings in the backend `.env` / `.env.dev` let you start the server without either service:

| Setting | `false` means | Effect |
| --- | --- | --- |
| `REDIS_ENABLED` | Use an in-memory stand-in for Redis | Everything works; caches and revoked sessions are lost on every restart and are not shared between processes |
| `DB_ENABLED` | Do not connect to SQL Server; use a seeded in-memory data store | The server starts cleanly, `/health/ready` reports `databaseMode: disabled`, and sign-in, lists and edits work against demo data (admin user from `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD`, three roles, three departments, three users). Everything is lost on every restart |

Use `DB_ENABLED=false` to try the application or develop the UI without a database. Production refuses to start unless both are `true`. After changing either value, **restart the backend** (`--watch` does not watch `.env` files).

With Docker available, `npm run redis:start`, `redis:stop` and `redis:status` (inside the backend folder) start, stop and inspect a local Redis container named `access-control-redis`.

Never run `npm run migrate` against a database that already holds other applications' tables: the migration creates `Users`, `Roles`, `Departments` and more, and skips creating any table whose name already exists, which would leave a mismatched schema. Use a new, empty database for this project.

## 3. Create the database and logins

Run in SSMS, Azure Data Studio or `sqlcmd` as an administrator (full explanation in [MSSQL_SCHEMA_GUIDE.md](MSSQL_SCHEMA_GUIDE.md)):

```sql
CREATE DATABASE AccessControl;
GO
CREATE LOGIN access_control_migrator WITH PASSWORD = '<strong password 1>', CHECK_POLICY = ON;
CREATE LOGIN access_control_app      WITH PASSWORD = '<strong password 2>', CHECK_POLICY = ON;
GO
USE AccessControl;
GO
CREATE USER access_control_migrator FOR LOGIN access_control_migrator;
CREATE USER access_control_app      FOR LOGIN access_control_app;
ALTER ROLE db_ddladmin   ADD MEMBER access_control_migrator;
ALTER ROLE db_datareader ADD MEMBER access_control_migrator;
ALTER ROLE db_datawriter ADD MEMBER access_control_migrator;
ALTER ROLE db_datareader ADD MEMBER access_control_app;
ALTER ROLE db_datawriter ADD MEMBER access_control_app;
GO
```

For a quick local trial only, you may use the `sa` login of the Docker container instead.

## 4. Configure the backend

```bash
cd backend
cp .env.dev .env            # PowerShell: Copy-Item .env.dev .env
```

The server reads `.env` first and falls back to `.env.dev` (real environment variables override both), and refuses to start if any value is invalid. Keep `.env.dev` as the shared template and put your real values in `.env` (ignored by Git). Check **every line of this table**:

| Variable | Must be | Typical local value |
| --- | --- | --- |
| `DB_SERVER`, `DB_PORT` | Where SQL Server listens | `localhost`, `1433` |
| `DB_NAME` | The database from step 3 | `AccessControl` |
| `DB_USER`, `DB_PASSWORD` | A login with rights: the **migrator** for step 5, then the **app** login | |
| `DB_TRUST_SERVER_CERTIFICATE` | `true` for local/self-signed SQL Server | `true` |
| `REDIS_URL` | Reachable Redis | `redis://localhost:6379` |
| `JWT_ACCESS_SECRET` | 32+ random characters | generate (below) |
| `JWT_REFRESH_SECRET` | 32+ random characters, **different** from the access secret | generate (below) |
| `CORS_ORIGINS` | The exact browser address of the frontend | `http://localhost:5173` |
| `COOKIE_SECURE` | `false` over plain `http://localhost` (must be `true` in production) | `false` |
| `MFA_ENFORCEMENT` | `all`, `privileged` or `off`. Applies only with `DB_ENABLED=true` | `off` until you have a Google client ID |
| `GOOGLE_CLIENT_ID` | Required unless `MFA_ENFORCEMENT=off` (see the Google setup below) | |
| `SEED_ADMIN_USERNAME` | 3+ characters | `admin` |
| `SEED_ADMIN_PASSWORD` | **10+ characters with an upper-case letter, a lower-case letter and a digit** | `Admin@12345` |
| `SEED_ADMIN_EMAIL` | any email | `admin@example.com` |

Google setup for MFA (once per environment): in Google Cloud Console create an OAuth client of type *Web application*, add your site origins (for example `http://localhost:5173`) under *Authorised JavaScript origins*, and put its client ID in `GOOGLE_CLIENT_ID`. Users must sign in with the Google account whose email matches their registered email. The first sign-in links the account and shows 10 recovery codes once; an administrator can reset a user's MFA on the Users screen.

Generate each secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Common mistakes:

- **`SEED_ADMIN_PASSWORD` shorter than 10 characters** (for example `Admin@123`, 9 characters). The password policy applies, and the server stops at startup with `SEED_ADMIN_PASSWORD: Too small`. Use 10 or more.
- Leaving the placeholder JWT secrets: they pass validation but are public; replace them even locally.
- Using the same value for both JWT secrets: rejected.
- Putting real passwords in `.env.dev`: it is committed to Git. Copy it to `.env` and edit that instead.

## 5. Install, create the tables, create the admin

Run inside `backend` with the **migrator** credentials in `.env`:

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Create tables and reference data | `npm run migrate` |
| Create the first administrator | `npm run seed` |

(`npm run migrate` runs `node src/scripts/migrate.js`.)

Check:

```sql
SELECT MigrationName FROM dbo.SchemaMigrations;   -- 001_..., 002_...
SELECT Username FROM dbo.Users;                   -- admin
```

Then switch `DB_USER` / `DB_PASSWORD` in `.env` to the **app** login. Migrate and seed are safe to run again.

## 6. Start the backend

| Mode | Command |
| --- | --- |
| Development (auto restart) | `npm run dev` (runs `node --watch src/server.js`) |
| Production | `npm run start` (runs `node src/server.js`) |

The terminal should show `dependencies.connected` and `server.listening` with port 4000. If it exits, read the message: it lists the invalid variables or the unreachable service.

Check from another terminal:

```bash
curl http://localhost:4000/api/v1/health/live      # {"success":true,"data":{"status":"ok"}}
curl http://localhost:4000/api/v1/health/ready     # database: true, cache: true
```

Leave it running.

## 7. Install and start the frontend

In a **second terminal**:

```bash
cd frontend
npm ci
npm run dev
```

It prints `http://localhost:5173`. Nothing needs configuring: the dev server forwards `/api` to `http://localhost:4000`. If your backend uses another port, create `.env.local` containing `VITE_DEV_API_TARGET=http://localhost:<port>` and restart.

## 8. Sign in and check

1. Open <http://localhost:5173> (use `localhost` consistently; do not switch to `127.0.0.1` mid-session, the cookie is host-specific).
2. Click **Sign in**, enter `SEED_ADMIN_USERNAME` and the password from step 4.
3. You should see the dashboard with the full menu on the left.
4. Reload the page: you stay signed in.
5. Open **Users**: the admin is listed. Open **Audit logs**: the sign-in is recorded.

Next: create a department, a role, map them (Role mapping), set the role's access (Screen access), then create a user.

## 9. Checklist: all of these must be true

- [ ] SQL Server is running, reachable on the configured host/port, with TCP/IP enabled
- [ ] Redis is running and reachable at `REDIS_URL`
- [ ] The database exists and the login in `.env` can use it
- [ ] `backend/.env` exists (copied from `.env.dev`) with valid values (step 4)
- [ ] `npm run migrate` succeeded and `npm run seed` created the admin
- [ ] The backend is running and `/api/v1/health/ready` shows both services true
- [ ] The frontend is running and `CORS_ORIGINS` contains its exact address
- [ ] You browse the frontend through the same host name each time

## 10. When something is wrong

| What you see | Cause and fix |
| --- | --- |
| Backend exits: `Invalid environment configuration` | Neither `.env` nor `.env.dev` was found (run the command inside `backend`), or a listed variable is wrong: most often the seed password (10+ chars) or missing `JWT_*` / `DB_*` |
| `Login failed for user` or cannot connect to SQL Server | Wrong credentials, TCP/IP disabled, firewall, or wrong port; for local certificates set `DB_TRUST_SERVER_CERTIFICATE=true` |
| `Reference data "Admin" not found` | Run `npm run migrate` before `npm run seed` |
| `Migration ... was modified after it was applied` | An applied SQL file was edited; restore it and add a new migration |
| Backend exits with a Redis connection error | Start Redis or fix `REDIS_URL` |
| `/health/ready` returns 503 | The failing service is named `false` in the response |
| Login page says "Cannot reach the server" | Backend not running, or the proxy target differs from the backend port |
| Login works but a reload signs you out | Cookie not kept: use one host name; check `COOKIE_SECURE=false` on http |
| Browser shows CORS errors | Add the frontend's exact address to `CORS_ORIGINS` and restart the backend |
| "Too many failed attempts" | Wait 15 minutes or delete the Redis key `login:lock:*` |
| Menu empty after sign-in | The role has no screens (the seeded Admin has all); grant access in Screen access |
| Port already in use | Change `PORT` in the backend `.env` (and `VITE_DEV_API_TARGET`) or stop the other process |

More: backend [SETUP_STEPS.md](../backend/docs/SETUP_STEPS.md), frontend [SETUP_STEPS.md](../frontend/docs/SETUP_STEPS.md).

## 11. Daily use

| Task | Command (inside the package) |
| --- | --- |
| Start | backend `npm run dev`, frontend `npm run dev` |
| Stop | `Ctrl+C` in each terminal; `docker compose stop` for SQL Server and Redis |
| Apply new database changes after pulling code | backend `npm run migrate` |
| Install new packages after pulling code | `npm ci` |
| Run checks | `npm run lint`, `npm test` |

## 12. Running for production (summary)

1. Backend: `NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=1` behind a proxy, strong unique secrets, the **app** database login, HTTPS. `npm ci --omit=dev && npm run migrate && npm run start`.
2. Frontend: `npm ci && npm run build`, serve `dist/` (or the nginx Docker image) on the **same site** as the API with `/api` proxied to the backend, and unknown paths falling back to `index.html`.
3. Verify `/api/v1/health/ready`, sign in, change or disable the seed administrator.

Containers and CI/CD: see the backend and frontend `SETUP_STEPS.md` and `.github/workflows`.
