# Silent token refresh

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |
| Backend counterpart | `backend/docs/AUTHENTICATION.md` |

## 1. Summary

Users stay signed in while they work. The 24-hour access token is renewed automatically, and a request that fails because the token just expired is repeated transparently. People only see the sign-in page when the session really ended (7 days, signed out, account disabled).

## 2. Why

Short-lived tokens are safer, but asking people to sign in every day, or showing errors when a token expires mid-click, is not acceptable.

## 3. How it works (user view)

- Reloading the page keeps you signed in.
- Leaving the tab idle for days and coming back works until the session cap is reached.
- When the session ends you land on the sign-in page with the message "Your session has expired".

## 4. How it works (technical view)

Storage:

- **Access token**: in memory only (`lib/tokenStore.js`). Lost on reload.
- **Refresh token**: httpOnly cookie managed by the browser, sent only to `/api/v1/auth/*`. Scripts cannot read it.

Four mechanisms, all in `lib/http.js`:

1. **Bearer header**: a request interceptor adds `Authorization: Bearer <token>`.
2. **Bootstrap on load**: `bootstrapSession()` (auth slice, run once from `App.jsx`) calls `POST /auth/refresh`; the cookie restores the session and the profile (user, permissions, menu) comes back in the same response. A 401 simply means "signed out".
3. **Hint**: the API adds `X-Token-Refresh-Hint: true` when under an hour is left; the response interceptor starts a background refresh.
4. **Retry on expiry**: a `401 TOKEN_EXPIRED` triggers one refresh, then the original request is replayed (`_retried` guards against loops).

Safety rules:

- **Single flight**: all callers share one in-flight refresh promise (`refreshSession`), so ten parallel 401s cause one refresh.
- **Rotation race** (two tabs): the server answers `REFRESH_TOKEN_ROTATED` when another tab just rotated the cookie; the client waits 300 ms and retries up to twice, now using the new cookie.
- **No recursion**: login and refresh use a separate Axios client (`authClient`) without interceptors.
- **End of session**: refresh failing with 401/403, or any `TOKEN_INVALID`, `TOKEN_MISSING`, `SESSION_REVOKED`, calls `onSessionExpired`: clears the token, the React Query cache and notifications, and sets the auth state to signed out, which routes to `/login`. A network error during refresh does **not** sign the user out.
- `store.js` registers the callbacks with `configureSessionHandlers`, so `http.js` never imports the Redux store (no import cycle).
- Signing out calls `POST /auth/logout` (best effort: local sign-out always succeeds), then clears the token and caches.

## 5. Where the code is

| Area | File |
| --- | --- |
| Interceptors, refresh, retry | `src/lib/http.js` |
| Token holder | `src/lib/tokenStore.js` |
| Auth state and thunks | `src/store/slices/authSlice.js` |
| Wiring | `src/store/store.js`, `src/App.jsx` |
| Error type | `src/lib/errors.js` |

## 6. Permissions

Not applicable; it works for every signed-in user.

## 7. Translations

`auth.sessionExpired`, `auth.signedOut`, `errors.INVALID_CREDENTIALS`, `errors.ACCOUNT_LOCKED`, `errors.REFRESH_TOKEN_REUSED`, `errors.SESSION_EXPIRED`.

## 8. Configuration

`ROTATION_RETRY_DELAY_MS` (300), `MAX_ROTATION_RETRIES` (2), request timeout 30 s in `lib/http.js`; `TOKEN_REFRESH_HINT_HEADER` in `config/constants.js`. Token lifetimes are backend settings.

## 9. Testing and verification

- Manual: sign in, reload (stay signed in), sign out (back to login), open two tabs and use both.
- Short-lifetime test: run the API with `ACCESS_TOKEN_TTL_SECONDS=30` and `ACCESS_TOKEN_REFRESH_HINT_SECONDS=20`; use the app for a minute and watch the network tab: `POST /auth/refresh` appears and no request fails.
- Break it on purpose: delete the cookie in the browser tools and call any API: you are sent to login.

## 10. Rollout and rollback

Needs the backend refresh endpoint and cookie settings (`COOKIE_SECURE`, `SameSite`). In production serve web and API from the same site (the nginx image proxies `/api`).

## 11. Known limits

- A signed-out tab still shows stale screens until its next request fails.
- If the API runs on another domain, the cookie needs `SameSite=None; Secure` and CORS with credentials; the default setup avoids this by using one origin.
