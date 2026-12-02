# Authentication: who is calling?

Authentication answers *"who are you?"*. It is done with a username and password at sign-in, then two JSON Web Tokens (JWT): a short-lived **access token** and a longer-lived **refresh token**. The same flow serves the browser app and Postman/curl; the server never trusts the client to say who it is.

Code: `src/modules/auth/` (routes, service, repository, schemas), `src/utils/tokens.js`, `src/utils/password.js`, `src/middleware/authenticate.js`, `src/middleware/rateLimiters.js`. For *what a signed-in user may do* see [AUTHORIZATION.md](AUTHORIZATION.md); for the cache and markers used here see [REDIS.md](REDIS.md).

## 1. Summary of the design

| Topic | Decision |
| --- | --- |
| Credentials | Username + password, checked with bcrypt (cost 12) |
| Access token | JWT, HS256, **24 hours**, sent as `Authorization: Bearer <token>`, kept in memory by the browser app |
| Refresh token | JWT, HS256, **3 days**, **rotated on every use**, httpOnly cookie, stored (hashed) in SQL Server |
| Session length cap | **7 days** from the original login (`SESSION_MAX_DAYS`), then sign in again |
| Renewal | Automatic and invisible in the browser app (see the frontend docs) |
| Sign out | Revokes the session at once (SQL Server + Redis marker) |
| Theft detection | Re-using an already-replaced refresh token revokes the whole session |
| Brute force | 5 wrong passwords per username+IP lock that pair for 15 min; IP rate limit on auth routes |
| Secrets | Two different secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`), 32+ characters, environment only |

## 2. Endpoints

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `POST /auth/login` | public (rate limited) | Username/password -> tokens + profile |
| `POST /auth/refresh` | refresh token (cookie or body) | New access token and a new refresh token |
| `POST /auth/logout` | any valid token, optional | Revoke the session (idempotent) |
| `GET /auth/me` | access token | Current profile, permissions, menu |

## 3. Sign-in step by step

1. **Validate** the body with zod (`username` 1-100 chars, `password` 1-128). No password-strength rules here so existing passwords always work.
2. **Lockout check** in Redis for this username+IP.
3. **Find the user** by username (not deleted). Compare the password with bcrypt. If the user does not exist, a dummy bcrypt comparison runs, so response time does not reveal which usernames exist.
4. **On failure**: increment the failure counter (lock after 5), write `SESSION.LOGIN_FAILED` to the audit **file** (not the database, so attackers cannot fill the table) and return `401 INVALID_CREDENTIALS` (same message for unknown user and wrong password).
5. **Check the account**: user active and role active, otherwise `403 ACCOUNT_DISABLED` (only after the password was right, so this does not reveal accounts).
6. **Create a session** in one SQL transaction: a new *family id* (the session id), the first refresh-token row, `LastLoginAt`, and a `LOGIN` audit row.
7. **Sign the tokens**, set the refresh cookie, and return the access token, expiry times and the profile (user, permissions, menu) so the client needs no extra call.

From step 6 on, logs and audit rows are attributed to the user (`setContextUser`).

## 3a. The tokens

Access token claims: `sub` (user id), `username`, `sid` (session id), `jti` (token id), `iat`, `exp`, `iss`, `aud`.
Refresh token claims: `sub`, `sid`, `jti`, `iat`, `exp`, `iss`, `aud`.

- Verification pins the algorithm (`HS256`), issuer (`JWT_ISSUER`) and audience (`JWT_AUDIENCE`).
- The two token types use **different secrets**, so a refresh token can never be used as an access token or the other way round.
- **Roles and permissions are not in the token.** They are read per request (cached), so changes apply immediately; see AUTHORIZATION.md.
- Lifetimes: `ACCESS_TOKEN_TTL_SECONDS` (86400), `REFRESH_TOKEN_TTL_DAYS` (3), `SESSION_MAX_DAYS` (7).

## 4. Calling the API (every request)

`authenticate` runs on every protected route:

1. Read `Authorization: Bearer <token>` -> `401 TOKEN_MISSING` if absent.
2. Verify signature, expiry, issuer, audience -> `401 TOKEN_INVALID` or `401 TOKEN_EXPIRED`.
3. Check Redis for `session:revoked:{sid}` -> `401 SESSION_REVOKED` (Redis down -> `503`).
4. Load the user (cache, then SQL). Missing -> `401 SESSION_REVOKED`; user or role inactive -> `403 ACCOUNT_DISABLED`.
5. Attach `req.auth` and add the user to the log context.
6. If the token has less than `ACCESS_TOKEN_REFRESH_HINT_SECONDS` (1 h) left, add the header `X-Token-Refresh-Hint: true`.

## 5. Renewing: refresh token rotation

```text
client holds refresh token R1
POST /auth/refresh (R1)
   server: verify R1, find it in dbo.RefreshTokens, not revoked, session under 7 days old,
           user still active
   server: in ONE transaction create R2 (same family), mark R1 revoked "ROTATED" (compare-and-set)
   server: return new access token + R2 (cookie replaced)
```

- Only the **SHA-256 hash** of each refresh token is stored, never the token itself.
- Each new token expires at `min(now + 3 days, session start + 7 days)`: active people stay signed in for up to 7 days, then sign in again.
- **Two tabs at once**: the second request finds R1 already rotated within `REFRESH_REUSE_GRACE_SECONDS` (10 s). That is not treated as theft; it returns `401 REFRESH_TOKEN_ROTATED` and the client simply retries with the cookie the first request just set. The compare-and-set `UPDATE ... WHERE RevokedAt IS NULL` guarantees only one request wins.
- **Reuse after the grace window**: R1 comes back later, so someone else has a copy. The whole family is revoked (`REUSE_DETECTED`), the Redis marker kills the access token, `auth.refresh_reuse_detected` is logged, and the answer is `401 REFRESH_TOKEN_REUSED`.
- A revoked session (logout, disabled user, password change) answers `401 SESSION_REVOKED`; an over-age one `401 SESSION_EXPIRED`; a bad/expired token `401 REFRESH_TOKEN_INVALID` / `REFRESH_TOKEN_EXPIRED`.
- The cookie `refresh_token`: `httpOnly`, `Secure` (production), `SameSite=Strict` by default, path `/api/v1/auth` (never sent to other endpoints), expiry = token expiry. Cookie settings: `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `COOKIE_DOMAIN`.
- For clients that cannot use cookies set `RETURN_REFRESH_TOKEN_IN_BODY=true` and send `{ "refreshToken": "..." }` to `/auth/refresh`. Browsers should leave it `false`.

## 6. Signing out

`POST /auth/logout` identifies the session from the refresh token (cookie/body) or, failing that, the access token (even if expired). It then:

1. Revokes every refresh token of that session (`LOGOUT`).
2. Writes `session:revoked:{sid}` in Redis for 24 h, so the access token stops working immediately.
3. Writes a `LOGOUT` audit row and clears the cookie.

It is idempotent: an unknown or garbage token still returns `204`.

Sessions are also ended automatically in these cases:

- **User disabled or deleted**: all refresh tokens are revoked and the user cache is cleared, so the still-valid access token is refused on its very next use (`403 ACCOUNT_DISABLED` or `401 SESSION_REVOKED`).
- **Password changed by an administrator**: all refresh tokens are revoked, so no session can be renewed. An access token that was already issued keeps working until it expires (at most 24 hours). If that is too long for you, lower `ACCESS_TOKEN_TTL_SECONDS` or also write the `session:revoked:*` markers for the user's sessions (see the runbook).

## 7. Passwords

- Stored as bcrypt hashes (`bcryptjs`, cost `BCRYPT_COST`, default 12) in `Users.PasswordHash`; never returned or logged.
- Policy (enforced on create and change): at least 10 characters, upper-case, lower-case and a digit, at most 72 bytes (bcrypt ignores anything beyond 72 bytes, so longer values are rejected instead of silently truncated).
- Passwords are changed by an administrator editing the user (a self-service reset flow is not built yet).

## 8. Protection against abuse

| Measure | Detail |
| --- | --- |
| Lockout | 5 failures for the same username **and IP** -> locked 15 minutes (`LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCKOUT_SECONDS`); scoped by IP so a stranger cannot lock a real user out of their account |
| IP rate limit | 60 requests / 15 min on `/auth/*` (`RATE_LIMIT_AUTH_PER_15_MIN`), 600 / min overall |
| Timing | Same work for unknown user and wrong password |
| CSRF | Refresh cookie is `SameSite=Strict`, path-scoped, and only the refresh/logout routes read it; all other routes need the bearer header, which a cross-site page cannot set |
| XSS | Access token only in memory; refresh token httpOnly (not readable by scripts); strict CSP in the nginx image |

## 9. Data stored: `dbo.RefreshTokens`

| Column | Meaning |
| --- | --- |
| `TokenId` | The JWT `jti` |
| `FamilyId` | Session id (JWT `sid`); all rotations of one login share it |
| `UserId` | Owner |
| `TokenHash` | SHA-256 of the token (hex) |
| `IssuedAt`, `ExpiresAt` | Token validity |
| `FamilyCreatedAt` | When the session started (drives the 7-day cap) |
| `RevokedAt`, `RevokedReason`, `ReplacedByTokenId` | `ROTATED`, `LOGOUT`, `REUSE_DETECTED`, `USER_DISABLED`, `PASSWORD_CHANGED`, `SESSION_EXPIRED` |
| `IpAddress`, `UserAgent` | Where the session came from (for investigations) |

Rows are purged by a background job every 6 hours once expired for more than a day.

## 10. Logging and audit of authentication events

| Event | Where |
| --- | --- |
| `auth.login_succeeded`, `auth.token_refreshed`, `auth.logout` | app log |
| `SESSION.LOGIN_FAILED`, `SESSION.LOGIN_BLOCKED`, `SESSION.REUSE_DETECTED` | audit **file** |
| `LOGIN`, `LOGOUT` | `dbo.AuditLogs` (shown in the Audit logs screen) |
| `auth.account_locked`, `auth.refresh_reuse_detected` | app log, level `warn` |

## 11. Configuration

| Variable | Default | Notes |
| --- | --- | --- |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | required | 32+ chars, different from each other |
| `JWT_ISSUER`, `JWT_AUDIENCE` | `access-control-api`, `access-control-app` | |
| `ACCESS_TOKEN_TTL_SECONDS` | 86400 | |
| `ACCESS_TOKEN_REFRESH_HINT_SECONDS` | 3600 | When the hint header starts |
| `REFRESH_TOKEN_TTL_DAYS` | 3 | Must be <= `SESSION_MAX_DAYS` |
| `SESSION_MAX_DAYS` | 7 | Hard session cap |
| `REFRESH_REUSE_GRACE_SECONDS` | 10 | Concurrent-tab window |
| `RETURN_REFRESH_TOKEN_IN_BODY` | false | API clients without cookies |
| `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `COOKIE_DOMAIN` | false, strict, none | `COOKIE_SECURE` must be true in production |
| `BCRYPT_COST` | 12 | 10-15 |
| `LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCKOUT_SECONDS` | 5, 900 | |

## 12. Runbook

**See active sessions of a user**

```sql
SELECT FamilyId, MIN(IssuedAt) AS started, MAX(ExpiresAt) AS validUntil, MAX(IpAddress) AS lastIp
FROM dbo.RefreshTokens
WHERE UserId = @userId AND RevokedAt IS NULL AND ExpiresAt > SYSUTCDATETIME()
GROUP BY FamilyId;
```

**Force one user out right now**: disable the user in the Users screen (revokes refresh tokens and clears the cache). Equivalent by hand: `UPDATE dbo.RefreshTokens SET RevokedAt = SYSUTCDATETIME(), RevokedReason = 'USER_DISABLED' WHERE UserId = @id AND RevokedAt IS NULL;` then `redis-cli DEL authz:user:<id>` and, for a specific live session, `redis-cli SET session:revoked:<family-id-lowercase> 1 EX 86400`.

**Rotate the JWT secrets** (suspected leak, or routine): change both secrets and restart. Every access and refresh token becomes invalid, so everybody signs in again. There is no overlap period.

**Change lifetimes**: environment variables only; restart. New values apply to newly issued tokens.

**Investigate a login problem**: take the `requestId` from the response and search `logs/app-*.log` and `logs/audit-*.log`.

## 13. Error codes

| Status | Code | Meaning / client action |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Body invalid |
| 401 | `INVALID_CREDENTIALS` | Wrong username or password |
| 401 | `TOKEN_MISSING`, `TOKEN_INVALID` | Not signed in |
| 401 | `TOKEN_EXPIRED` | Refresh, then retry |
| 401 | `REFRESH_TOKEN_INVALID`, `REFRESH_TOKEN_EXPIRED` | Sign in again |
| 401 | `REFRESH_TOKEN_ROTATED` | Another request just refreshed; retry with the latest cookie |
| 401 | `REFRESH_TOKEN_REUSED` | Session revoked for safety; sign in again |
| 401 | `SESSION_REVOKED`, `SESSION_EXPIRED` | Signed out / over 7 days; sign in again |
| 403 | `ACCOUNT_DISABLED` | User or role inactive |
| 429 | `ACCOUNT_LOCKED`, `TOO_MANY_REQUESTS` | Wait |
| 503 | `SERVICE_UNAVAILABLE` | Redis down (revocation check fails closed) |

## 14. Known limits

- HS256 uses shared secrets: every service that verifies tokens must hold the secret. Move to RS256/ES256 with a key pair if other services must verify tokens without being able to create them.
- No self-service password reset or SSO yet. A password reset would plug into `auth.service`; MFA is described in section 15.
- Revoked-session markers live in Redis: keep Redis persistent (see REDIS.md).

## 15. Multi-factor authentication (Google)

A second sign-in step that applies only when `DB_ENABLED=true`; the in-memory demo mode never asks for it, so the demo administrator signs in with the password alone.

**Flow**

1. `POST /auth/login` checks the password. When MFA applies it answers `200 { mfaRequired, mfaToken, mfaTokenExpiresAt, nonce, enrolled, googleClientId }` and sets **no** cookie. `mfaToken` is a 5 minute JWT with its own audience, so it cannot be used as an access token.
2. The browser shows Google's sign-in button, passing `nonce` to Google. Google returns an **ID token** that contains the same nonce.
3. `POST /auth/mfa/verify` with `{ mfaToken, googleCredential }` (or `{ mfaToken, recoveryCode }`). The server verifies the ID token (signature, expiry, audience = `GOOGLE_CLIENT_ID`, verified email) and that its nonce belongs to this challenge, then opens the session exactly like a normal login.
4. **First time (`enrolled: false`)**: the verified Google account is linked to the user and 10 single-use recovery codes are returned **once** in the same response (`recoveryCodes`). With `MFA_REQUIRE_EMAIL_MATCH=true` the Google email must equal the user's registered email. One Google account can be linked to one user only.

**Settings**

| Variable | Meaning |
| --- | --- |
| `MFA_ENFORCEMENT` | `all` (default): every user. `privileged`: only roles with write access to Users, Roles or Screen access. `off`: disabled |
| `GOOGLE_CLIENT_ID` | OAuth client of type *Web application* (Google Cloud Console > APIs & Services > Credentials). Add your site origin, for example `https://app.example.com` and `http://localhost:5173`, to *Authorised JavaScript origins*. No client secret is used |
| `MFA_REQUIRE_EMAIL_MATCH` | `true` (default): the Google email must equal the registered email when enrolling |

The server refuses to start with MFA enabled and no `GOOGLE_CLIENT_ID`.

**Protection**

- Wrong second-step attempts are counted per username and IP with the same lockout as passwords (`LOGIN_MAX_ATTEMPTS`), but in a separate counter, so knowing the password does not reset it.
- Recovery codes are stored as keyed HMAC hashes and spent with a compare-and-set update, so each works once even under concurrent requests.
- Enrolment and recovery-code use happen in the same transaction as opening the session; a failure leaves nothing half-done.

**Administrators**: `DELETE /users/:id/mfa` (needs write access to Users) removes the link and the recovery codes, revokes the user's sessions, writes an audit row and notifies the user. At the next sign-in the user enrols again. The Users screen shows an *MFA* column and a *Reset MFA* button.

**Data**: migration `003_mfa.sql` adds `dbo.UserMfa` and `dbo.MfaRecoveryCodes`.

**Content-Security-Policy**: the nginx image allows `https://accounts.google.com/gsi/` for the button. Remove those entries if you set `MFA_ENFORCEMENT=off`.
