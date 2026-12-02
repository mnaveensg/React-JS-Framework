# Cursor (keyset) pagination

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |
| Frontend | `useInfiniteList` and the virtualised `DataTable` (lazy loading) |

## 1. Summary

Every list endpoint returns one page at a time and a **cursor** that points to where the next page starts. Page 5,000 is as fast as page 1, and there is never a request that loads "everything".

## 2. Why

`OFFSET n` has to skip `n` rows on every request, so deep pages get slower with table size and can show duplicates or gaps while rows are inserted. A cursor ("rows with id below X") uses the primary key index and stays constant-time.

## 3. How it works

```sql
SELECT TOP (@limit)          -- limit + 1, see below
       ...
FROM dbo.Users u
WHERE u.IsDeleted = 0
  AND (@cursor IS NULL OR u.UserId < @cursor)
  AND (...optional filters...)
ORDER BY u.UserId DESC       -- newest first
OPTION (RECOMPILE);
```

1. The client requests `?limit=30` (first page).
2. The repository fetches `limit + 1` rows. The extra row only proves that another page exists.
3. `toPage(rows, limit, total)` drops the extra row, and sets `nextCursor` to the id of the last returned row (or `null` on the last page).
4. The next request sends `&cursor=<nextCursor>`.

Response:

```json
{ "success": true, "data": [ ... ], "meta": { "nextCursor": "4971", "total": 5000 } }
```

Details that matter:

- **`total`** is only calculated on the first page (no cursor) because `COUNT(*)` on a large table is expensive. The client keeps it from page one.
- **Ids**: tables with an `INT` key use `intPageQuerySchema` (cursor validated as a positive 32-bit integer). `AuditLogs` and `Notifications` have `BIGINT` keys: `bigintPageQuerySchema` validates the cursor as 1-18 digits and ids travel as **strings** (JavaScript numbers lose precision above 2^53).
- **Limit** default 30, maximum 100 (`DEFAULT_PAGE_SIZE`, `MAX_PAGE_SIZE`).
- **Search** is a prefix `LIKE 'abc%'` (index friendly) after escaping `%`, `_`, `[` and `\` with `toPrefixPattern`.
- **Optional filters** use `(@x IS NULL OR col = @x)` with `OPTION (RECOMPILE)` so every call gets a plan for its own parameter values.
- Ordering is fixed to the key (newest first). Sorting by other columns is intentionally not offered, because keyset paging needs a unique, indexed sort key.

## 4. Where the code is

| Area | File |
| --- | --- |
| Schemas and `toPage` | `src/db/pagination.js` |
| LIKE escaping | `src/utils/text.js` (`toPrefixPattern`) |
| SQL examples | `users.repository.js`, `roles.repository.js`, `audit.repository.js`, `notifications.repository.js` |
| Tests | `tests/validation.test.js` (defaults, caps, cursor validation, `toPage`) |

## 5. API

Query parameters on every list: `limit`, `cursor`, `search` (not on audit logs/notifications, which have their own filters).

## 6. Security

The cursor is validated by zod before it reaches SQL (and is passed as a typed parameter), so it cannot be used for injection. `limit` is capped to protect the database.

## 7. How to verify

`GET /users?limit=2` then `GET /users?limit=2&cursor=<nextCursor>`; the last page returns `nextCursor: null`. In the UI scroll a long list: the footer shows "270 of 5000 loaded" growing while only a few rows are in the page.

## 8. Adding pagination to a new list

1. Pick the schema (`intPageQuerySchema` or `bigintPageQuerySchema`) and `.extend({...})` with your filters.
2. In the repository select `TOP (@limit)` with `limit + 1`, `WHERE (@cursor IS NULL OR Id < @cursor)` and `ORDER BY Id DESC`.
3. Return `toPage(rows, limit, total)`; compute `total` only when there is no cursor.
4. Make sure the filter columns are indexed.

## 9. Known limits

- Order is by id only; "sort by name" needs a composite cursor `(name, id)`.
- `total` is approximate for the life of a scrolling session (new rows are not counted until the first page is reloaded).
