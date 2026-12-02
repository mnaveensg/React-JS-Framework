# Route guards and permissions

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |
| Backend counterpart | `backend/docs/AUTHORIZATION.md` |

## 1. Summary

The menu, the routes and the action buttons follow the signed-in user's role: a screen without **read** access is not in the menu and shows a "No access" page if opened by URL; buttons that create, edit or delete appear only with **write** access.

## 2. Why

Users should only see what they can use. The UI rules are a convenience: the API enforces the same permissions on every request, so hiding something here is never the only protection.

## 3. How it works (user view)

- After sign-in the left menu shows only permitted screens. A role with no screens sees "No access".
- Typing the address of a screen you cannot read shows the "No access" page, not an error.
- Read-only users see data but no New/Edit/Delete buttons, and the role grid is read-only.

## 4. How it works (technical view)

Data: the sign-in and refresh responses carry `profile = { user, permissions, menu }`. `permissions` is `{ [screenKey]: { read, write } }`; `menu` lists readable screens (label key, route, group, order). Stored in the auth slice, refreshed on every token refresh (so permission changes arrive automatically).

Building blocks (`features/auth/guards.jsx`, `usePermission.js`):

| Piece | Role |
| --- | --- |
| `ProtectedRoute` | Wraps `/app/*`: spinner while the session loads, redirect to `/login` (remembering the target path) when signed out |
| `RequireAccess screenKey` | Route wrapper: renders the screen only with `read`, otherwise `ForbiddenPage` |
| `AppIndexRedirect` | `/app` goes to the first screen in the menu, or "No access" |
| `usePermission(screenKey)` | `{ canRead, canWrite }` for hiding buttons |
| `Sidebar` | Renders `profile.menu` grouped by `menuGroup`; icon from `components/layout/navIcons.js` |
| `CrudPage` | Shows the create button and row actions only when `canWrite` |

Redirect safety: after sign-in the app only follows a remembered path that starts with `/app`, so a crafted link cannot send users to another site.

## 5. Where the code is

| Area | File |
| --- | --- |
| Guards | `src/features/auth/guards.jsx` |
| Permission hook | `src/features/auth/usePermission.js` |
| Route table | `src/routes.jsx` |
| Menu | `src/components/layout/Sidebar.jsx`, `navIcons.js` |
| Keys | `SCREEN_KEYS` in `src/config/constants.js` (must match `dbo.Screens.ScreenKey`) |

## 6. Permissions

Screen keys: `dashboard`, `overview`, `users`, `roles`, `departments`, `role-departments`, `screen-access`, `audit-logs`.

## 7. Translations and accessibility

`forbidden.title`, `forbidden.message`, `nav.*`. Menu is a `<nav>` with a skip-to-content link; collapsed items keep an accessible name.

## 8. Adding a protected screen

1. `SCREEN_KEYS` entry, `ROUTES` entry.
2. Lazy page + `<Route element={<RequireAccess screenKey=... />}>` in `routes.jsx`.
3. Icon in `navIcons.js` (the menu and dashboard need one for every screen key, or rendering fails).
4. `nav.<name>` translation in both languages.
5. Backend: screen row, `requireAccess` on its routes, grant to Admin (see the backend authorization document).

## 9. Testing and verification

Create a role with only *Dashboard: read* and a user in it; sign in: one menu item, `/app/users` shows "No access", and a direct API call returns 403. Give Users read only: list visible, no buttons. Give write: buttons appear.

## 10. Known limits

- Changes to a user's permissions appear in the UI after the next token refresh or reload (the API applies them at once, so the worst case is a visible button that returns 403).
- Permissions are per screen and level; per-row rules are not modelled.
