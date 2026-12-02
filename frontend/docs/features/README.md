# Feature documents (frontend)

One short document per important feature: **what it is, why it exists, how it works, where the code is, how to configure and verify it, and what to watch out for.**

## When to write one

Create a feature document in the same pull request that adds or substantially changes a feature, for example a new screen family, a reusable component other screens will use, a change to sign-in/session handling, or anything affecting accessibility, performance or translations. Small bug fixes and internal refactors do not need one.

## How to write one

1. Copy [_TEMPLATE.md](_TEMPLATE.md) to `<feature-name>.md` (lower-case, hyphens).
2. Fill every section (write "None" instead of deleting a section when unsure).
3. Add a row to the index below (newest first) and link it from the coding guide where relevant.
4. If the feature has a server side, document that in `backend/docs/features/` and link the two.
5. Update `Status` and `Last updated` whenever the feature changes.

## Index

| Feature | Summary | Status |
| --- | --- | --- |
| [Silent token refresh](silent-token-refresh.md) | Session renewal without the user noticing | Done |
| [Route guards and permissions](route-guards-and-permissions.md) | Which screens and buttons a user sees | Done |
| [Lazy, virtualised tables](lazy-virtual-table.md) | Smooth tables for very large lists | Done |
| [CrudPage](crud-page.md) | One reusable master screen | Done |
| [Theme and language](theme-and-i18n.md) | Light/dark mode and translations | Done |

Related: [CODING_GUIDE.md](../CODING_GUIDE.md), [SETUP_STEPS.md](../SETUP_STEPS.md), [USER_MANUAL.md](../USER_MANUAL.md).
