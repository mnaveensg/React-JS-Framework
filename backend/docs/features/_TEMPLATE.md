# Feature name

| | |
| --- | --- |
| Status | Proposed / In progress / Done / Deprecated |
| Added | YYYY-MM-DD |
| Last updated | YYYY-MM-DD |
| Owner | name or team |
| Pull request / issue | link |

## 1. Summary

One or two sentences: what the feature does for whom.

## 2. Why

The problem or requirement it solves. What was the alternative and why was it not chosen?

## 3. How it works

The flow in plain language, with a small diagram or numbered steps. Include the important rules and edge cases (empty input, concurrency, failures, very large data).

## 4. Where the code is

| Area | File(s) |
| --- | --- |
| Routes | |
| Service | |
| Repository / SQL | |
| Schemas (validation) | |
| Other | |

## 5. Data

Tables and columns added or changed (migration file name), indexes, retention.

## 6. API

Endpoints, who may call them (screen and level), request and response examples, error codes.

## 7. Configuration

Environment variables or constants, defaults, and what changing them does.

## 8. Security and privacy

Who can see or change what, personal data involved, what is logged, abuse cases considered.

## 9. Observability

Log messages and fields to search for, metrics, how to tell it is healthy or failing.

## 10. Testing and verification

Unit tests, steps in `.github/scripts/api-smoke.mjs`, manual checks.

## 11. Rollout and rollback

Migration order, feature flags, how to undo it safely.

## 12. Known limits and future work

What it deliberately does not do yet.

## 13. Related documents

Links to guides and other feature documents.
