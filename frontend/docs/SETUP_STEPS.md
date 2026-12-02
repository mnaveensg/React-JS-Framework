# Frontend setup and run steps (JavaScript)

Follow these steps in order. Each says how to check that it worked.

## 1. Prerequisites

| Need | Version | Check |
| --- | --- | --- |
| Node.js | 20 or newer | `node -v` |
| npm | 10 or newer | `npm -v` |
| The backend API | running on port 4000 (see `backend/docs/SETUP_STEPS.md`) | `curl http://localhost:4000/api/v1/health/live` |
| A user to sign in with | created by `npm run seed` in the backend | |

## 2. Install

```bash
cd frontend
npm ci
```

## 3. Configure (optional in development)

Nothing is required in development: Vite proxies `/api` to `http://localhost:4000`, so the browser talks to one origin and the httpOnly refresh cookie works without CORS.

Only if your API runs elsewhere, update `.env.dev`:

```bash
# API on a different port/host during development
VITE_DEV_API_TARGET=http://localhost:5000
```

| Variable | Used when | Meaning |
| --- | --- | --- |
| `VITE_DEV_API_TARGET` | `npm run dev` | Where the dev server forwards `/api` |
| `VITE_API_BASE_URL` | build time | API base used by the browser. Keep the default `/api/v1` when a proxy serves both; use a full URL only for a separate API domain (then enable CORS and cross-site cookies on the backend) |

Variables prefixed `VITE_` are baked into the built files and visible to everyone: never put secrets in them.

## 4. Run in development

```bash
npm run dev
```

Open <http://localhost:5173>. Check:

1. The home page appears (dark or light following your system).
2. Click **Sign in**, enter the seeded admin credentials, and the dashboard opens with the menu on the left.
3. Reload the page: you stay signed in (the session is restored from the cookie).

Use `localhost` consistently (not a mix of `localhost` and `127.0.0.1`) so the cookie is sent.

## 5. Quality checks

```bash
npm run format:check
npm run lint
npm test
```

`npm run format` fixes formatting.

## 6. Production build

```bash
npm run build        # bundle into dist/
npm run preview      # serves dist/ locally on http://localhost:4173 for a final check
```

`dist/` is static files. Serve them with any web server with two rules: unknown paths fall back to `index.html` (single page app), and `/api/` is proxied to the backend on the **same domain**.

## 7. Docker (nginx)

From the repository root:

```bash
docker build -f frontend/Dockerfile -t access-control-web .
docker run --rm -p 8080:8080 -e API_UPSTREAM=host.docker.internal:4000 access-control-web
```

- `API_UPSTREAM` is the `host:port` of the backend (default `backend:4000`, the service name in a compose or Kubernetes setup).
- The nginx config (`nginx.conf.template`) adds security headers including a strict Content-Security-Policy, caches hashed assets for a year, never caches `index.html`, and proxies `/api/`.
- Production backend settings that go with it: `TRUST_PROXY=1`, `COOKIE_SECURE=true`, HTTPS in front of nginx.

## 8. Deployment checklist

1. Backend deployed and migrated; `GET /api/v1/health/ready` returns 200.
2. Frontend image (or `dist/`) served over HTTPS on the same site as the API.
3. Sign in with the seeded administrator, then create real users and change or disable the seed account.
4. Confirm the response headers of the home page contain `Content-Security-Policy`.

CI (`.github/workflows/ci.yml`) runs format, lint, tests and the build; CD (`cd.yml`) publishes the images on a `vX.Y.Z` tag.

## 9. Troubleshooting

| Problem | Fix |
| --- | --- |
| Login says it cannot reach the server | Backend not running, or wrong `VITE_DEV_API_TARGET`; restart `npm run dev` after changing it |
| Sign-in works but a reload logs you out | Cookie not stored: use the same host name every time; in production use HTTPS with `COOKIE_SECURE=true` and the same site for web and API |
| Blank page after deploy | Server is not falling back to `index.html`, or `VITE_API_BASE_URL` points to the wrong place |
| `/api` returns the HTML page | The proxy rule for `/api/` is missing |
| `Too many requests` | Rate limit (60 per 15 minutes for sign-in); wait or raise `RATE_LIMIT_AUTH_PER_15_MIN` on the backend |
| Menu is empty after sign-in | The user's role has no screens; grant access in Screen access (as an administrator) |
| Text appears as `users.title` | A translation key is missing from `src/i18n/locales/en.json` |
| Styles missing in production | The build step did not run, or a custom server blocks `/assets/` |
