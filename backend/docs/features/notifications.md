# Notifications

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |
| Frontend | Bell in the header (unread badge, popup list, mark as read) |

## 1. Summary

The API creates short messages for users when something relevant to them happens. The browser shows them in a popup from the bell icon. Messages are stored as **translation keys and parameters**, not as text, so each user sees them in their own language.

## 2. Why

Users should learn about account and access changes without asking an administrator, and the message must follow the language chosen in the UI.

## 3. How it works

Who creates notifications today:

| Trigger | Recipient | Keys |
| --- | --- | --- |
| A user is created | the new user | `notifications.welcome.title/message` |
| An administrator edits a user (not self) | that user | `notifications.userUpdated.*` |
| Screen access of a role is saved | every active, non-deleted user of the role (one set-based `INSERT ... SELECT`) | `notifications.accessChanged.*` |

Creation happens **inside the transaction** of the change that caused it (`notifyUser(userId, message, tx)` / `notifyRole(roleId, message, tx)`), so a rolled-back change never leaves a notification behind.

A notification row holds: `Type` (`info`, `success`, `warning`, `error`), `TitleKey`, `MessageKey`, `Params` (JSON, for example `{"by":"admin"}`), `IsRead`, `CreatedAt`, `ReadAt`. The UI translates with `t(titleKey)` and `t(messageKey, params)`.

Reading: the UI polls the unread count every 60 seconds while the tab is visible, loads the list when the popup opens, and loads older pages when the list is scrolled to the end.

## 4. Where the code is

| Area | File |
| --- | --- |
| SQL and helpers | `src/modules/notifications/notifications.repository.js` (`notifyUser`, `notifyRole`, `listNotifications`, `countUnread`, `markNotificationRead`, `markAllNotificationsRead`, `purgeNotificationsOlderThan`) |
| Endpoints | `src/modules/notifications/notifications.routes.js` |
| Callers | `users.service`, `screenAccess.service` |
| Purge | `src/jobs/maintenance.js` |

## 5. Data (`dbo.Notifications`)

`NotificationId` (BIGINT), `UserId`, `Type`, `TitleKey`, `MessageKey`, `Params`, `IsRead`, `CreatedAt`, `ReadAt`. Indexes: `(UserId, NotificationId DESC)` for the list, and a filtered index on unread rows `(UserId) WHERE IsRead = 0` for the badge.

## 6. API

All require a signed-in user; every query is limited to the caller's own rows.

| Endpoint | Notes |
| --- | --- |
| `GET /notifications?limit=20&cursor=&unreadOnly=true` | Newest first, cursor paginated |
| `GET /notifications/unread-count` | Count capped at 100 (the badge shows "99+") so the query stays cheap |
| `PATCH /notifications/{id}/read` | Idempotent, `204` even if already read |
| `POST /notifications/read-all` | `204` |

## 7. Configuration

Retention: notifications older than **90 days** are deleted by the maintenance job (constant `NOTIFICATION_RETENTION_DAYS` in `src/jobs/maintenance.js`), in batches of 5,000 every 6 hours. Poll interval is a frontend constant (`NOTIFICATION_POLL_MS`).

## 8. Security and privacy

A user can never read or mark another user's notifications (the user id comes from the token). Messages contain only keys and short parameters such as the acting username; do not put sensitive data in `Params`.

## 9. Observability

Maintenance logs `maintenance.purged` with the number of rows. Slow list queries appear as `db.slow_query`.

## 10. Testing and verification

`api-smoke.mjs` checks that a new user has the welcome notification. Manual: edit a user as admin, sign in as that user, see the badge.

## 11. Adding a new notification

1. Pick keys `notifications.<name>.title` and `.message`.
2. Add them to both frontend locale files (`en.json`, `ta.json`).
3. Call `notifyUser`/`notifyRole` inside the transaction of the triggering change.

## 12. Known limits and future work

- Polling means up to 60 seconds delay. Use Server-Sent Events or WebSockets for instant delivery.
- `notifyRole` writes one row per user in the role; for roles with very many users, move it to a background job.
- No per-user notification preferences or email/push channels yet.
