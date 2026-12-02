# Feature name

| | |
| --- | --- |
| Status | Proposed / In progress / Done / Deprecated |
| Added | YYYY-MM-DD |
| Last updated | YYYY-MM-DD |
| Owner | name or team |
| Pull request / issue | link |
| Backend counterpart | link to `backend/docs/features/...` or "None" |

## 1. Summary

One or two sentences: what the user can now do.

## 2. Why

The need it serves and the alternatives considered.

## 3. How it works (user view)

What the user sees and does, step by step, including empty, loading, error and no-permission states.

## 4. How it works (technical view)

State (Redux slice / React Query key / local state), data flow, important rules and edge cases (concurrency, very large data, slow network, session expiry).

## 5. Where the code is

| Area | File(s) |
| --- | --- |
| Screen / component | |
| Hooks | |
| State (slice, query keys) | |
| API calls | |
| Translations | |

## 6. Permissions

Screen key and level required; what is hidden or disabled without it. Reminder: the server enforces the real rule.

## 7. Translations and accessibility

New i18n keys (English and Tamil), keyboard behaviour, labels, focus handling, small-screen and dark-mode behaviour.

## 8. Configuration

Constants and environment variables with defaults.

## 9. Testing and verification

Unit tests and the manual checklist: keyboard only, 360 px wide, dark mode, Tamil, read-only user, empty list, API error.

## 10. Rollout and rollback

Feature flags, dependencies on a backend release, how to disable it.

## 11. Known limits and future work

## 12. Related documents
