# API user manual

For anyone calling the API: front-end developers, testers using Postman or curl, and other systems. The browser app uses exactly the same API, so everything here behaves identically for every client.

Base URL (local): `http://localhost:4000/api/v1`

## 1. Quick tour with Postman

1. Import `docs/postman/access-control.postman_collection.json` from the project root (Import -> File).
2. In the collection **Variables** set `baseUrl`, `username` and `password` (your admin).
3. Run **Auth -> Login**. Its test script stores `accessToken`; Postman keeps the refresh cookie automatically.
4. Run any other request. They send `Authorization: Bearer {{accessToken}}`.
5. When the token expires (24 h) run **Auth -> Refresh access token**.

## 2. Authentication step by step (curl)

```bash
# 1. Sign in (-c saves the refresh cookie)
curl -s -c cookies.txt -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"YOUR-PASSWORD"}'

# 2. Call an API with the accessToken from the response
curl -s http://localhost:4000/api/v1/auth/me -H "Authorization: Bearer ACCESS_TOKEN"

# 3. Renew before/after expiry (-b sends the cookie, -c stores the new one)
curl -s -b cookies.txt -c cookies.txt -X POST http://localhost:4000/api/v1/auth/refresh \
  -H "Content-Type: application/json" -d '{}'

# 4. Sign out (revokes the session at once)
curl -s -b cookies.txt -X POST http://localhost:4000/api/v1/auth/logout \
  -H "Authorization: Bearer ACCESS_TOKEN" -H "Content-Type: application/json" -d '{}'
```

Rules:

| Token | Lifetime | Where it goes |
| --- | --- | --- |
| Access token | 24 hours | `Authorization: Bearer <token>` header |
| Refresh token | 3 days, replaced on every refresh, 7 day hard cap per session | httpOnly cookie, or `{"refreshToken": "..."}` in the body if the server has `RETURN_REFRESH_TOKEN_IN_BODY=true` |

- Using an **old** refresh token again after it was replaced ends the whole session (`REFRESH_TOKEN_REUSED`). Always use the newest one.
- A response header `X-Token-Refresh-Hint: true` means the access token has under an hour left; refresh now.
- After five wrong passwords for the same username from the same IP, sign-in is blocked for 15 minutes (`429 ACCOUNT_LOCKED`).

> **MFA enabled (database mode only):** `POST /auth/login` may answer `{ "mfaRequired": true, "mfaToken": "...", "nonce": "...", "enrolled": true|false, "googleClientId": "..." }` instead of a session. Finish with `POST /auth/mfa/verify` and `{ "mfaToken": "...", "googleCredential": "<Google ID token>" }` or `{ "mfaToken": "...", "recoveryCode": "ABCD-EFGH-JKLM" }`; the response is then a normal session (plus `recoveryCodes` the first time). API clients that cannot run Google sign-in need `MFA_ENFORCEMENT=off`. Administrators reset a user with `DELETE /users/:id/mfa`. See AUTHENTICATION.md section 15.

## 3. Responses

Success:

```json
{ "success": true, "data": { }, "meta": { "nextCursor": "123", "total": 5000 } }
```

Failure (always this shape; quote `requestId` when reporting a problem):

```json
{ "success": false, "error": { "code": "ACCESS_DENIED", "message": "Missing write access to users", "requestId": "..." } }
```

Validation failures add `details`: `[{ "path": "email", "message": "..." }]`.

| Status | Meaning |
| --- | --- |
| 200 / 201 / 204 | OK / created / OK without body |
| 400 | Invalid input (`VALIDATION_ERROR`) or a business rule (`ROLE_NOT_MAPPED_TO_DEPARTMENT`) |
| 401 | No/invalid/expired token or revoked session (`TOKEN_MISSING`, `TOKEN_INVALID`, `TOKEN_EXPIRED`, `SESSION_REVOKED`, `INVALID_CREDENTIALS`, `REFRESH_TOKEN_*`) |
| 403 | Signed in but not allowed (`ACCESS_DENIED`, `ACCOUNT_DISABLED`, `PROTECTED_RESOURCE`) |
| 404 | Not found |
| 409 | Duplicate (`DUPLICATE`) or still in use (`IN_USE`) |
| 429 | Too many requests / account locked |
| 503 | Redis unavailable (session checks fail closed) |

Rate limits: 600 requests per minute per IP overall; 60 per 15 minutes on `/auth/*`. Each response has `X-Request-Id`; you may send your own `X-Request-Id` (8-64 letters, digits, dashes).

## 4. Paging through lists

All list endpoints are cursor based and fast at any size:

```text
GET /users?limit=30                    first page, meta.total included
GET /users?limit=30&cursor=4971        next page: use meta.nextCursor from the previous response
GET /users?search=jane                 prefix search (username, name, email)
GET /users?departmentId=2&roleId=3&isActive=true
```

`limit` is 1-100 (default 30). `nextCursor` is `null` on the last page. Newest rows come first.

## 5. Resources

Permissions: a role needs **read** on a screen to list and **write** to create/change/delete. Write implies read.

| Resource | Endpoints | Body for create/update |
| --- | --- | --- |
| Users (`users`) | `GET /users`, `POST /users`, `PUT /users/{id}`, `DELETE /users/{id}` | `username` (create only, letters/digits/`._-`), `password` (create; optional on update; 10+ chars, upper+lower+digit), `fullName`, `email`, `departmentId`, `roleId`, `isActive` |
| Roles (`roles`) | `GET/POST /roles`, `PUT/DELETE /roles/{id}`, `GET /roles/options?departmentId=` | `name`, `description`, `isActive` |
| Departments (`departments`) | `GET/POST /departments`, `PUT/DELETE /departments/{id}`, `GET /departments/options` | `name`, `description`, `isActive` |
| Role mapping (`role-departments`) | `GET/POST /role-departments`, `DELETE /role-departments/{id}` | `roleId`, `departmentId` |
| Screen access (`screen-access`) | `GET/PUT /screen-access/roles/{roleId}` | `{"permissions":[{"screenId":1,"canRead":true,"canWrite":false}]}` replaces the whole matrix |
| Overview | `GET /overview/summary` | none |
| Audit logs (`audit-logs`) | `GET /audit-logs?entityType=USER&action=UPDATE&performedBy=admin` | none |
| Notifications (any signed-in user) | `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/{id}/read`, `POST /notifications/read-all` | none |
| Health (public) | `GET /health/live`, `GET /health/ready` | none |

Example: create a user.

```bash
curl -s -X POST http://localhost:4000/api/v1/users \
  -H "Authorization: Bearer ACCESS_TOKEN" -H "Content-Type: application/json" \
  -d '{"username":"jane.doe","password":"Str0ngPassword","fullName":"Jane Doe","email":"jane@example.com","departmentId":1,"roleId":1,"isActive":true}'
```

Business rules worth knowing:

- A user's role must be mapped to their department (create the pair in role mapping first).
- Deleting a role or department that has users, or a mapping that users rely on, returns `409 IN_USE`.
- The system **Admin** role cannot be renamed, deactivated, deleted or have its screen access changed; you cannot delete or deactivate your own account.
- Deleting is a soft delete; every change is recorded in the audit log with who and when.
- Disabling a user, deleting a user or changing their password ends their sessions.
- Role/permission changes apply immediately (within seconds, cache is invalidated).

## 6. Troubleshooting for API users

| You see | Do this |
| --- | --- |
| `401 TOKEN_MISSING` | Add the `Authorization: Bearer ...` header |
| `401 TOKEN_EXPIRED` | Call `/auth/refresh`, then retry |
| `401 REFRESH_TOKEN_REUSED` / `SESSION_REVOKED` | Sign in again |
| `403 ACCESS_DENIED` | Ask an administrator to grant read/write on that screen to your role |
| `400 VALIDATION_ERROR` | Read `error.details` for the field and message |
| `429` | Wait and retry; check `Retry-After`/`RateLimit-*` headers |
