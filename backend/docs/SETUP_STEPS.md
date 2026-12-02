# Backend setup and run steps (JavaScript)

Follow these steps in order. Each step says how to check that it worked. Allow for Windows (PowerShell or Git Bash) and Linux/macOS; commands are the same unless noted.

## 1. Prerequisites

| Need | Version | Check |
| --- | --- | --- |
| Node.js | 20 or newer | `node -v` |
| npm | 10 or newer | `npm -v` |
| SQL Server | 2016 SP1 or newer (2022 recommended) | `SELECT @@VERSION;` |
| Redis | 6 or newer | `redis-cli ping` returns `PONG` |

No SQL Server or Redis yet? From the repository root run (needs Docker):

```bash
export MSSQL_SA_PASSWORD='Choose-A-Strong-Passw0rd'   # PowerShell: $env:MSSQL_SA_PASSWORD='...'
docker compose up -d
```

## 2. Install dependencies

```bash
cd backend
npm ci
```

`npm ci` installs the exact versions from `package-lock.json`. Check: the command ends without errors and `node_modules/` exists.

## 3. Prepare the database

1. Create the database and the two logins (migration user and runtime user) by following [../../../docs/MSSQL_SCHEMA_GUIDE.md](../../docs/MSSQL_SCHEMA_GUIDE.md) sections 2 and 3.
2. Keep the passwords for step 4.

## 4. Configure the environment

```bash
cp .env.dev .env        # Windows PowerShell: Copy-Item .env.dev .env
```

Edit `.env`. Values you must change:

| Variable | What to put |
| --- | --- |
| `DB_SERVER`, `DB_PORT`, `DB_NAME` | Your SQL Server host, port (default 1433) and database |
| `DB_USER`, `DB_PASSWORD` | Migration user for step 5, runtime user afterwards |
| `DB_TRUST_SERVER_CERTIFICATE` | `true` only for local/self-signed servers |
| `REDIS_URL` | `redis://localhost:6379` or your Redis URL (`rediss://` for TLS) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Two **different** random strings of 32+ characters (generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
| `CORS_ORIGINS` | The browser origin(s) of the frontend, e.g. `http://localhost:5173` |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_EMAIL` | The first administrator (password: 10+ characters with upper, lower and a digit) |

Token lifetimes (defaults match the brief): `ACCESS_TOKEN_TTL_SECONDS=86400` (24 h), `REFRESH_TOKEN_TTL_DAYS=3`, `SESSION_MAX_DAYS=7`. Explanation: [../../../docs/PROJECT_MANUAL.md](../../docs/PROJECT_MANUAL.md) section 5.

Never commit `.env`. If a value is wrong the server refuses to start and lists every problem.

## 5. Create the tables and the first admin

```bash
npm run migrate     # applies database/migrations/*.sql in order
npm run seed        # creates the administrator from SEED_ADMIN_*
```

Check:

```sql
SELECT * FROM dbo.SchemaMigrations;           -- 001 and 002 listed
SELECT Username FROM dbo.Users;               -- your admin
```

Running `migrate` again is safe; applied files are skipped. After this step switch `DB_USER`/`DB_PASSWORD` in `.env` to the runtime user.

## 6. Start the API (development)

```bash
npm run dev         # node --watch: restarts on every change
```

Check (new terminal):

```bash
curl http://localhost:4000/api/v1/health/live      # {"success":true,"data":{"status":"ok"}}
curl http://localhost:4000/api/v1/health/ready     # database + redis both true
```

First login (replace the password with your seed password):

```bash
curl -i -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"YOUR-SEED-PASSWORD"}'
```

You should get `200`, an `accessToken` in the body and a `Set-Cookie: refresh_token=...` header. Then start the frontend (see its setup steps).

## 6a. Quality checks

```bash
npm run format:check
npm run lint
npm test
```

## 7. Production run

The JavaScript template has no build step: the `src/` files are what runs.

```bash
npm ci --omit=dev
npm run migrate               # node src/scripts/migrate.js
npm run start                 # node src/server.js
```

Production checklist:

- `NODE_ENV=production` and `COOKIE_SECURE=true` (the server refuses to start otherwise).
- `TRUST_PROXY=1` when a reverse proxy or load balancer is in front.
- HTTPS everywhere; serve the frontend and `/api` from the same site (see the frontend setup steps).
- Run under a process manager or container so it restarts on failure. The process handles `SIGTERM` gracefully.
- Back up SQL Server; ship `logs/` to your log system or keep `LOG_RETENTION_DAYS` appropriate.

## 8. Docker

From the repository root (the build context must be the repository root so the migrations are included):

```bash
docker build -f backend/Dockerfile -t access-control-api .
docker run --rm -p 4000:4000 --env-file backend/.env access-control-api
```

Run migrations with the same image: `docker run --rm --env-file ... access-control-api node src/scripts/migrate.js`.

## 9. CI/CD

- **CI** (`.github/workflows/ci.yml`): format, lint, tests, then an integration job that starts SQL Server and Redis, migrates, seeds and runs the API smoke test.
- **CD** (`.github/workflows/cd.yml`): on a `vX.Y.Z` tag builds and pushes images to GitHub Container Registry; optional migration job (needs a `production` environment and DB secrets).

## 10. Troubleshooting

| Problem | Fix |
| --- | --- |
| `Invalid environment configuration` | Fix the variables listed in the message |
| `Login failed for user` / cannot connect | Check `DB_*`, SQL Server TCP/IP enabled on port 1433, firewall; for local certs set `DB_TRUST_SERVER_CERTIFICATE=true` |
| `Migration ... was modified after it was applied` | Someone edited an applied migration. Restore the file and add a new migration instead |
| `Reference data "Admin" not found` on seed | Run `npm run migrate` first |
| `503` / Redis errors | Redis not running or wrong `REDIS_URL` |
| Account locked after wrong passwords | Wait `LOGIN_LOCKOUT_SECONDS` (15 min) or delete the Redis keys `login:lock:*` |
| Port 4000 in use | Change `PORT` in `.env` (and the frontend proxy target) |
| Browser cannot call the API (CORS) | Add the exact frontend origin to `CORS_ORIGINS` |
