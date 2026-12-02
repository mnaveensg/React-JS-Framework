# Redis: what it does and how it is managed

Redis is used as a fast side store next to SQL Server. It is **never the only copy of important data**: users, roles, permissions and refresh tokens live in SQL Server. Redis holds copies (caches), short-lived security markers and counters.

Code: `src/cache/redis.js` (client and key builders), `src/modules/authz/authz.service.js` (permission cache), `src/middleware/authenticate.js` (revocation check), `src/modules/auth/auth.service.js` (lockout, revocation), `src/modules/overview/overview.service.js` (counts cache).

## 1. What is stored

| Key pattern | Value | TTL | Written by | Read by | Purpose |
| --- | --- | --- | --- | --- | --- |
| `authz:user:{userId}` | JSON of the user (id, username, name, email, role, department, `isActive`) | 5 min | `getAuthUser` on a cache miss | every authenticated request | Avoids a SQL query per request |
| `authz:role:{roleId}` | JSON `{ isActive, screens[], permissions{} }` | 5 min | `getRoleAccess` on a cache miss | every authenticated request | Permissions of a role without hitting SQL |
| `session:revoked:{sessionId}` | `1` | 24 h (`ACCESS_TOKEN_TTL_SECONDS`) | logout, refresh-token reuse detection | every authenticated request | Kills still-valid access tokens of a signed-out session immediately |
| `login:failures:{username}:{ip}` | counter | 15 min (`LOGIN_LOCKOUT_SECONDS`) | failed login | login | Counts wrong passwords |
| `login:lock:{username}:{ip}` | `1` | 15 min | 5th failed login (`LOGIN_MAX_ATTEMPTS`) | login | Blocks further attempts |
| `overview:summary` | JSON of five counts | 1 min | `getOverviewSummary` | dashboard and overview | Avoids `COUNT(*)` on big tables on every visit |

All keys are built in one place, `cacheKeys` in `src/cache/redis.js`. Never write a key string anywhere else, so readers and invalidators cannot drift apart. Usernames in keys are lower-cased.

## 2. Why Redis and not just SQL Server

- **Speed**: every API call needs the user's identity and the role's permissions. Without a cache that is two SQL queries per request.
- **Instant revocation**: access tokens are self-contained JWTs valid for 24 hours. A tiny Redis marker per signed-out session lets the server reject them at once.
- **Brute-force counters**: short-lived counters with automatic expiry are exactly what Redis is good at.

## 3. Cache-aside: how data gets in and out

```text
request -> GET authz:user:5
   hit  -> use it
   miss -> SELECT from SQL Server -> SET authz:user:5 EX 300 -> use it
```

Cache reads and writes **never break a request**: if Redis errors, the failure is logged (`cache.read_failed`, `cache.write_failed`) and the code falls back to SQL Server.

## 4. Invalidation (keeping caches correct)

A change must remove the stale copy as soon as the SQL transaction commits (never before, or a rollback would leave the cache wrong). This is done with `onCommit(tx, () => ...)`.

| Change | Done in | Key removed |
| --- | --- | --- |
| User edited, disabled, role/department changed, deleted | `users.service` | `authz:user:{id}` |
| Role edited (name, active flag) or deleted | `roles.service` | `authz:role:{id}` |
| Screen access saved for a role | `screenAccess.service` | `authz:role:{id}` |
| Counts (`overview:summary`) | not invalidated | expires within 1 minute, so dashboard numbers can lag by up to a minute |

If an invalidation itself fails it is logged as `cache.invalidate_failed`; the entry still expires by TTL (at most 5 minutes). Result: permission and account changes reach everyone within seconds, never later than 5 minutes even in a failure.

## 5. Failure behaviour (what happens when Redis is down)

| Area | Behaviour | Reason |
| --- | --- | --- |
| Permission/user cache | Falls back to SQL Server (slower, works) | Availability |
| Overview counts | Falls back to SQL Server | Availability |
| Login lockout | **Fails open**: logged as `auth.lockout_check_failed`, login continues | A cache outage must not stop valid users; the IP rate limiter still applies |
| Session revocation check | **Fails closed**: the request gets `503 SERVICE_UNAVAILABLE` | Accepting a possibly revoked token is a security risk |
| Server start | The API refuses to start if it cannot connect | Fail the deploy, not the first user |
| `/health/ready` | Returns 503 when Redis does not answer `PING` | Load balancers stop routing to the instance |

So Redis is "soft" for performance but "hard" for security checks: plan for it to be highly available in production.

## 6. Client configuration (`src/cache/redis.js`)

| Option | Value | Meaning |
| --- | --- | --- |
| `lazyConnect` | true | Connects explicitly at startup (`connectRedis`) |
| `enableOfflineQueue` | false | Commands fail immediately when disconnected instead of piling up |
| `maxRetriesPerRequest` | 2 | A command is retried twice, then fails |
| `retryStrategy` | `min(attempt * 200, 5000)` ms | Reconnects with a growing delay, capped at 5 s |

Connection string: `REDIS_URL`. Examples: `redis://localhost:6379`, with password `redis://:password@host:6379`, TLS `rediss://:password@host:6380`. On shutdown the server calls `quit()` so in-flight commands finish.

## 7. Operating Redis

**Sizing.** Entries are small (about 0.3-1 KB). 10,000 active users is roughly 5-10 MB. Memory is not a concern for a normal deployment.

**Persistence.** Turn on AOF (`appendonly yes`, already set in `docker-compose.yml`). If Redis loses its data, the revocation markers are lost: signed-out sessions whose access token has not yet expired become usable again until that token expires (refresh tokens stay revoked in SQL Server). Everything else is rebuilt automatically.

**Eviction.** Every key has a TTL. Use `maxmemory-policy noeviction` (or provide enough memory) so security markers are never evicted early.

**High availability.** Use a managed Redis with a replica and automatic failover. The API uses a single `REDIS_URL`; for Sentinel/Cluster adapt `src/cache/redis.js` (ioredis supports both).

**Several API instances.** They share the same Redis, so revocation and caches are consistent. Note: the HTTP rate limiter (`express-rate-limit`) keeps counters **in memory per instance**; switch it to `rate-limit-redis` when you run more than one instance.

**Security.** Do not expose Redis to the internet. Require a password/ACL and TLS across networks, and keep it in a private subnet. The data it holds is sensitive (identity, permission and session information).

## 8. Day-to-day commands

Use `SCAN`, not `KEYS`, on a busy server.

```bash
redis-cli ping                                    # PONG
redis-cli --scan --pattern 'authz:*' | head       # list cached identities and roles
redis-cli GET authz:role:2                        # see a role's cached permissions
redis-cli TTL authz:user:5                        # seconds until it expires (-2 = does not exist)
redis-cli DEL authz:role:2                        # force a reload of one role from SQL Server
redis-cli --scan --pattern 'login:lock:*'         # who is locked out
redis-cli DEL 'login:lock:jane:10.0.0.5'          # unlock one username/IP pair
redis-cli --scan --pattern 'session:revoked:*'    # revoked sessions
```

Force-sign-out one session (session id = `FamilyId` from `dbo.RefreshTokens`, lower-case):

```bash
redis-cli SET session:revoked:<family-id> 1 EX 86400
```

Avoid `FLUSHALL`/`FLUSHDB` in production: it wipes the revocation markers (see Persistence). If you must clear caches, delete only `authz:*` keys.

## 9. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Every API call returns 503 | Redis unreachable: check `REDIS_URL`, network, password; look for `redis.error` and `auth.revocation_check_failed` in the logs |
| API will not start: `Connection is closed` / timeout | Redis not running or wrong URL; fix and restart |
| A permission change does not show | Wait a few seconds; check `cache.invalidate_failed` in the logs; `DEL authz:role:<id>` to force it |
| User still sees old role after change | `DEL authz:user:<id>` |
| User locked out after wrong passwords | Wait 15 minutes or delete the `login:lock:*` key |
| Dashboard counts look slightly old | `overview:summary` lives 1 minute |
| Many `cache.read_failed` warnings | Redis is slow or flapping; investigate Redis, the API keeps working from SQL Server |

## 10. Changing or extending

- New cache entry: add a builder to `cacheKeys`, use `cacheGetJson`/`cacheSetJson` with a TTL from `CACHE_TTL_SECONDS` in `src/config/constants.js`, and add the invalidation inside the same `onCommit` as the SQL change that makes it stale. Document the key in the table in section 1.
- Shorter or longer caching: change `CACHE_TTL_SECONDS` (a shorter TTL limits how long a missed invalidation can hurt).
- Never cache secrets, password hashes or refresh tokens in Redis.
