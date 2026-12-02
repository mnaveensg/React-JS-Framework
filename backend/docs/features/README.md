# Feature documents (backend)

One short document per important feature. They explain **what it is, why it exists, how it works, where the code is, how to configure and verify it, and what to watch out for**. Use them to onboard people and to review changes.

## When to write one

Create a feature document in the same pull request that adds or substantially changes a feature, for example:

- a new module, endpoint family or background job,
- anything touching security, data retention, caching or performance,
- a behaviour another team or the frontend must know about.

Not needed for small bug fixes or internal refactors.

## How to write one

1. Copy [_TEMPLATE.md](_TEMPLATE.md) to `<feature-name>.md` (lower-case, hyphens: `export-to-csv.md`).
2. Fill every section; delete a section only if it truly does not apply (write "None" instead when unsure).
3. Add a row to the index below (newest first) and link the feature from any related guide.
4. Keep the document in sync when the feature changes. A stale feature document is worse than none: update `Status` and `Last updated`.

Also record the frontend side in `frontend/docs/features/` when the feature has a UI.

## Index

| Feature | Summary | Status |
| --- | --- | --- |
| [Audit trail](audit-trail.md) | Who created, edited or deleted what and when, in the database and in a log file | Done |
| [Notifications](notifications.md) | Per-user messages created by the API, translated by the UI | Done |
| [Cursor pagination](cursor-pagination.md) | Fast paging for lists of any size | Done |
| [Logging and request tracing](logging-and-request-tracing.md) | Structured daily log files with request id, user and time | Done |
| [Database migrations](database-migrations.md) | Versioned, checksummed SQL changes | Done |

Related guides one level up: [REDIS.md](../REDIS.md), [AUTHENTICATION.md](../AUTHENTICATION.md), [AUTHORIZATION.md](../AUTHORIZATION.md), [CODING_GUIDE.md](../CODING_GUIDE.md).
