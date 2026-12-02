# Logging and request tracing

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |

## 1. Summary

Every step the API takes is written to daily log files as one JSON object per line, with the **time**, **who** did it, from where, and a **request id** that ties all lines of one request together.

## 2. Why

To answer "what happened, to whom, when, and in which request?" from the files alone, without attaching a debugger, and to trace a user's problem from the id shown in an error message.

## 3. How it works

1. `assignRequestId` gives every request an id (a valid incoming `X-Request-Id` or a new UUID) and returns it in the `X-Request-Id` response header and in every error body.
2. After the body is parsed, `requestContext` stores `{ requestId, ip }` in Node's `AsyncLocalStorage`. Anything running for that request, including awaited database and cache calls, can read it without passing parameters.
3. `authenticate` / login add `userId` and `username` to the same context.
4. The logger adds `timestamp` (ISO, UTC), then `requestId`, `userId`, `username`, `ip` **automatically** to each line, and redacts sensitive keys.
5. `httpLogger` writes one `http.request` line per finished request: method, path (no query string), status, duration in ms, user.

Example line:

```json
{"timestamp":"2026-11-30T07:23:14.566Z","level":"info","message":"role.updated","requestId":"a721b92a-7907-4ede-959c-71dca3805130","userId":1,"username":"admin","ip":"10.0.0.5","roleId":4}
```

### Files

| File | Content | Level |
| --- | --- | --- |
| `logs/app-YYYY-MM-DD.log` | Everything | `LOG_LEVEL` and up |
| `logs/error-YYYY-MM-DD.log` | Errors only | error |
| `logs/audit-YYYY-MM-DD.log` | Business events, one per change ([audit-trail.md](audit-trail.md)) | info |

Daily rotation, gzip of old files, kept `LOG_RETENTION_DAYS` days. In development the app log is also printed (coloured) to the console. In tests logging is silent.

### Message naming

`entity.event` in lower case: `user.created`, `auth.login_succeeded`, `db.slow_query`, `cache.read_failed`, `authz.denied`, `http.request`, `maintenance.purged`. Details go in fields, not in the message text, so logs stay searchable.

### What is never logged

- Request bodies and query strings (they can contain passwords and personal data); only the path is logged.
- Values of keys that look sensitive: names containing `password`, `secret`, `token`, `authorization`, `cookie`, `hash` are replaced by `[REDACTED]`. Add anything new and sensitive to that list in `src/logging/logger.js` or avoid logging it.
- SQL parameter values: slow-query logs contain the statement text only.

## 4. Where the code is

| Area | File |
| --- | --- |
| Logger and redaction | `src/logging/logger.js` |
| Async context, `getActor()` | `src/logging/requestContext.js` |
| Request id, http logging | `src/middleware/requestLogging.js` |
| Error logging | `src/middleware/errorHandler.js` |

## 5. Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `LOG_DIR` | `logs` | Folder (relative to the working directory) |
| `LOG_LEVEL` | `info` | `error`, `warn`, `info`, `http`, `debug` |
| `LOG_RETENTION_DAYS` | `30` | Days of files to keep |
| `DB_SLOW_QUERY_MS` | `500` | Statements slower than this are logged as `db.slow_query` |

In containers write to a mounted volume or ship the files (or stdout) to your log platform; keep `logs/` writable by the app user.

## 6. How to use it when something goes wrong

1. Get the `requestId` (response header `X-Request-Id` or `error.requestId` in the body).
2. `grep <requestId> logs/app-*.log logs/error-*.log logs/audit-*.log`: you see the request, every step, the error with stack trace and any audit event, with the user.
3. Useful searches: `"level":"error"`, `"message":"authz.denied"`, `"message":"db.slow_query"`, `"username":"jane"`.

## 7. Writing good log lines

```js
logger.info('department.created', { departmentId: id, name });   // yes
logger.error('redis.error', { error });                          // errors: pass the Error object
logger.info(`created ${name} with password ${pw}`);              // never
```

Log at the end of a business step (after commit-worthy work), not inside loops over many rows.

## 8. Testing and verification

Start the API and call `/health/live`: a line with `http.request`, `requestId` and `status` appears in `logs/app-*.log`. Trigger a 401 and check that the response `requestId` is in the file.

## 9. Known limits and future work

- Files are local to each instance. For several instances use a log shipper (or add a transport for your platform).
- No metrics or distributed tracing yet; the request id is the correlation key to pass to other services (send it as `X-Request-Id`).
