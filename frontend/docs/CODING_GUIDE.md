# Frontend coding guide (JavaScript)

A guide for developers working in `frontend`: React 19 (JSX), Vite, Tailwind CSS 4, Redux Toolkit slices, TanStack Query, react-hook-form + zod, i18next. Project-wide rules: [../../../docs/WORKING_RULES.md](../../docs/WORKING_RULES.md).

## 1. The mental model

- **Server data** (lists, lookups, counts) lives in **TanStack Query**. **App state** (session, theme, sidebar, toasts, notifications) lives in **Redux Toolkit slices**.
- Screens are thin: they compose reusable parts. A master screen (users, roles, departments, mappings) is mostly *columns + a form + an API path* handed to `CrudPage`.
- Permissions come from the server at sign-in. The UI only hides what a user may not do; the API enforces the real rules.
- Every user-visible string is translated; every colour comes from design tokens, so light/dark works everywhere.

## 2. Folder map (`src/`)

| Path | What lives there |
| --- | --- |
| `main.jsx`, `App.jsx`, `routes.jsx` | Providers, session bootstrap, the route table (lazy loaded screens) |
| `config/constants.js` | `ROUTES`, `SCREEN_KEYS`, `API_PATHS`, page sizes, languages, error codes |
| `config/env.js` | Reads `VITE_API_BASE_URL` |
| `lib/http.js` | Axios clients, bearer token, silent refresh, `apiGet/apiGetPage/apiPost/apiPut/apiPatch/apiDelete` |
| `lib/errors.js` | `ApiError` (status, code, message, field errors) and `toApiError` |
| `lib/tokenStore.js` | The access token, in memory only |
| `lib/crud.js` | `createCrudApi(path)` for create/update/remove |
| `lib/queryClient.js`, `format.js`, `cn.js` | Query defaults, date/number formatting, class merging |
| `store/` | `store.js`, typed hooks, `slices/authSlice`, `uiSlice`, `notificationSlice` |
| `hooks/` | `useInfiniteList`, `useErrorMessage`/`useToast`, `useDebouncedValue`, `useTheme`, `useApplyFieldErrors` |
| `components/ui/` | Design-system controls (see section 6) |
| `components/data/` | `DataTable`, `CrudPage`, `NamedEntityForm`, `FormParts`, `useAuditColumns`, cells |
| `components/layout/` | App shell: `AppLayout`, `Sidebar`, `Header`, `NotificationBell`, `UserMenu`, theme and language switchers |
| `features/<screen>/` | One folder per screen: page, columns hook, form |
| `i18n/` | `index.js` and `locales/en.json`, `locales/ta.json` |
| `index.css` | Tailwind import, design tokens, dark mode variant |

## 3. How the app starts and signs in

1. `main.jsx` wraps the app in the Redux, Query and Router providers.
2. `App.jsx` dispatches `bootstrapSession()` once: it calls `POST /auth/refresh` using the httpOnly cookie. Success -> user is signed in after a page reload; failure -> user is signed out (no error shown).
3. `ProtectedRoute` shows a spinner while the session is loading, redirects to `/login` when signed out (remembering where the user wanted to go), otherwise renders the app layout.
4. `RequireAccess screenKey="users"` renders the screen only when the role has **read** on it, otherwise the "No access" page.
5. `LoginPage` dispatches the `login` thunk; on success it navigates to the remembered path (only paths starting with `/app` are honoured).

### Token handling (`lib/http.js`)

- The access token is kept in memory (`tokenStore`); the refresh token is an httpOnly cookie the browser handles, so injected scripts cannot read either from storage.
- A request interceptor adds `Authorization: Bearer`.
- Response `401 TOKEN_EXPIRED` -> one shared refresh (`refreshSession`), then the original request is replayed automatically.
- Header `X-Token-Refresh-Hint: true` -> refresh quietly in the background.
- Refresh failure with 401/403 -> `onSessionExpired` clears caches and sends the user to login with a message.
- `store.js` wires these callbacks (`configureSessionHandlers`) so `http.js` never imports the store.

## 4. Routing, permissions, menu

- `routes.jsx` lists every screen. Each screen is `lazy()` imported, so it is its own download.
- The menu (`Sidebar`) is built from `profile.menu`, which the API returns already filtered by the role's read access; the icon for each screen is looked up in `components/layout/navIcons.js` by screen key.
- `usePermission('users')` returns `{ canRead, canWrite }` for showing/hiding buttons.

## 5. Data fetching

```ts
// A paged list: loads on demand, supports filters, cached by React Query
const list = useInfiniteList({ queryKey: ['users'], path: API_PATHS.users, params: { search, roleId } });
// list.rows, list.total, list.hasNextPage, list.fetchNextPage, list.isLoading, list.isError ...
```

- Params that are `undefined` or `''` are dropped, so a cleared filter returns to the unfiltered list.
- After a change call `queryClient.invalidateQueries({ queryKey: ['users'] })`. `CrudPage` already does this for every list, the dropdown lookups and the overview counts.
- Single resources: `useQuery({ queryKey, queryFn: ({ signal }) => apiGet<T>(path, params, signal) })`. Passing `signal` cancels stale requests.
- Errors are always `ApiError`; show them with `useErrorMessage()` (translated by code, falls back to the server text) and `useToast()`.

## 6. Component catalogue

**Form controls** (`components/ui`): all accept `label`, `error`, `hint`, `required` and work with `register()`.

| Component | Notes |
| --- | --- |
| `Input`, `PasswordInput` | `leftIcon`, `rightSlot`; password has a show/hide button |
| `Select` | Native select; `options={[{ value, label }]}`, `placeholder` adds an empty first option |
| `Textarea`, `Checkbox`, `Switch` | `Switch` is a styled `role="switch"` checkbox |
| `Button` | `variant` primary/secondary/outline/ghost/danger, `size` sm/md/lg/icon/iconSm, `loading`, `leftIcon` |

**Feedback and layout:** `Modal` (bottom sheet on phones), `ConfirmDialog`, `Popover`, `Tabs`, `SearchInput`, `Badge`, `Alert`, `Toaster`, `Card`, `EmptyState`, `Skeleton`, `Spinner`, `PageHeader`, `Avatar`. Import from `@/components/ui`.

**More building blocks** (all in `@/components/ui`):

| Component | Use |
| --- | --- |
| `Stepper` | Progress through a multi-step flow; `current` is a zero-based index, optional `onStepClick` lets users go back (used by the MFA sign-in) |
| `Tabs` | `variant` pill or underline, optional icon and count per tab, arrow-key navigation |
| `Accordion` | Collapsible sections, `type` single or multiple, controlled or not |
| `Breadcrumbs` | Location trail; `AppBreadcrumbs` builds it from the permitted menu |
| `Drawer`, `Modal` | Side sheet and centred dialog; both use `useOverlay` (scroll lock, focus, Esc) |
| `DropdownMenu` | Action list from a trigger; items can be checkbox items |
| `Tooltip`, `ProgressBar`, `CopyButton` | Hover/focus hint, determinate progress, copy-to-clipboard with confirmation |
| `ErrorState`, `QueryBoundary` | One standard loading / error / empty decision for query-driven panels |

Table screens get column show/hide (remembered per table) and CSV export from `useTableView` + `TableToolbar`; give a column `csv` when the exported text differs from what the cell shows. CSV cells that start with `=`, `+`, `-` or `@` are neutralised against spreadsheet formula injection. The command palette (Ctrl/Cmd+K) lists the permitted screens plus theme, language and sign-out; add commands in `CommandPalette`.

**Data:**

| Component | Purpose |
| --- | --- |
| `DataTable` | Virtualised, infinite table. Columns: `{ key, header, cell(row), className, hideBelow }`; `hideBelow: 'md'` hides the column on small screens. Optional `renderActions(row)` adds the actions column |
| `CrudPage` | Whole master screen. See the recipe below |
| `NamedEntityForm` | Name + description + active; used by roles and departments |
| `useAuditColumns` | Created by/at and updated by/at columns |

**Forms** use react-hook-form with a zod schema built inside `useMemo` from `t`, so validation messages are translated. Server field errors are applied with `useApplyFieldErrors(serverError, setError)` and the generic message is shown with `<ServerError />`.

## 7. Recipe: add a master screen (example: locations)

Prerequisite: the backend endpoint `/locations` and the `locations` screen row exist (see the backend coding guide).

1. **Constants** `config/constants.js`: add `locations` to `ROUTES`, `SCREEN_KEYS`, `API_PATHS`.
2. **Data shape**: there are no type files in the JavaScript template. A location row is `{ id, name, description, isActive, createdBy, createdAt, updatedBy, updatedAt }` (all master rows carry the four audit fields); see the API manual for every payload.
3. **Columns** `features/locations/useLocationColumns.jsx`:

   ```jsx
   export const useLocationColumns = () => {
     const { t } = useTranslation();
     const audit = useAuditColumns();
     return useMemo(
       () => [
         { key: 'name', header: t('fields.name'), className: 'flex-2 min-w-48', cell: (row) => <TitleCell title={row.name} /> },
         { key: 'status', header: t('common.status'), className: 'w-28 shrink-0', cell: (row) => <StatusBadge isActive={row.isActive} /> },
         ...audit,
       ],
       [t, audit],
     );
   };
   ```

4. **Page** `features/locations/LocationsPage.jsx` (reusing `NamedEntityForm` because a location is "name + description + active"):

   ```jsx
   const api = createCrudApi(API_PATHS.locations);

   export const LocationsPage = () => {
     const columns = useLocationColumns();
     return (
       <CrudPage
         i18nPrefix="locations"
         screenKey={SCREEN_KEYS.locations}
         queryKey="locations"
         path={API_PATHS.locations}
         api={api}
         columns={columns}
         getRowLabel={(row) => row.name}
         renderForm={(props) => <NamedEntityForm {...props} />}
       />
     );
   };
   export default LocationsPage;
   ```

5. **Route** `routes.jsx`: a `lazy` import and a `<Route element={<RequireAccess screenKey={SCREEN_KEYS.locations} />}>` block.
6. **Menu icon** `components/layout/navIcons.js`: add an icon for `locations` (a screen without an icon makes the menu and dashboard crash, so do not skip this step).
7. **Translations** in both locale files: `nav.locations` and a `locations` block with `title, subtitle, create, createTitle, editTitle, deleteTitle, deleteMessage, created, updated, deleted, searchPlaceholder`.

For a screen with its own fields, write a form like `features/users/UserForm.jsx` and pass it in `renderForm`.

`CrudPage` options: `renderFilters` (extra filter controls) with `filterParams` (sent as query params), `allowEdit={false}` (create/delete only), `canEditRow`/`canDeleteRow` (hide a button per row), `getDeleteParams` (extra values for the delete message), `modalSize`.

## 8. Styling, theme and responsiveness

- Use the tokens defined in `index.css`: `bg-app`, `bg-surface`, `bg-surface-muted`, `border-line`, `text-content`, `text-content-muted`, and the `brand-*` palette. They switch automatically in dark mode. Avoid raw colours (`bg-white`) in components.
- Dark mode is the `dark` class on `<html>`, set by `useThemeEffect` from the Redux `ui.theme` (`light`, `dark`, `system`). `public/theme-init.js` applies it before first paint.
- Mobile first: stack on small screens and add `sm:`/`md:`/`lg:` for larger ones. Tables hide secondary columns with `hideBelow`; modals become bottom sheets; the sidebar is a drawer below `lg`.
- Change the look in one place: palette and shadows in `index.css`, control styling in `components/ui`.

## 9. Internationalisation

- `const { t } = useTranslation();` then `t('users.title')`. Interpolation: `t('dashboard.greeting', { name })` with `{{name}}` in the JSON.
- Add every key to **both** `en.json` and `ta.json` (a missing Tamil key falls back to English).
- Keys that the server drives must exist too: `errors.<ERROR_CODE>` and `notifications.<name>.title/message`.
- New language: add `xx.json`, register it in `i18n/index.js` and `LANGUAGES` in `config/constants.js`. Dates and numbers use `lib/format.js` with the active language.

## 10. State slices

| Slice | State | Main actions |
| --- | --- | --- |
| `auth` | `status`, `profile` (user, permissions, menu), `loginError`, `sessionEndReason` | `bootstrapSession`, `login`, `logout`, `sessionRefreshed`, `sessionExpired` |
| `ui` | `theme`, `sidebarCollapsed`, `mobileSidebarOpen`, `toasts` | `setTheme`, `toggleSidebarCollapsed`, `setMobileSidebarOpen`, `pushToast`, `dismissToast` |
| `notifications` | `items`, `unreadCount`, `nextCursor`, `status` | `fetchUnreadCount`, `fetchNotifications`, `markNotificationRead`, `markAllNotificationsRead` |

Use the typed hooks `useAppSelector` / `useAppDispatch` from `store/hooks`. Theme and sidebar choices are saved to `localStorage` by a subscriber in `store.js`.

## 11. Testing and quality

- `npm test` runs Vitest (`src/**/*.test.js`); today it covers `lib` helpers. Add tests for pure logic next to the file.
- Before a pull request: `npm run format:check && npm run lint && npm test && npm run build`.
- ESLint includes the React hooks rules: keep hooks at the top level, list every dependency, and keep non-component exports (hooks, helpers) out of component files.
- Manual check list for a new screen: keyboard only, 360 px wide, dark mode, Tamil, a user with read-only access, an empty list, an API error.

## 12. JavaScript specifics

- No compiler checks types, so the safety net is: zod validation in forms, the lint rules, and tests. Add JSDoc to shared helpers and components with non-obvious props.
- Path alias `@/` maps to `src/` (configured in `vite.config.js` and `jsconfig.json`, which also gives editors go-to-definition).
- Files containing JSX use `.jsx`; plain modules use `.js`.
- Form fields that come from `<select>` are strings; convert to numbers on submit.
- Payload shapes: see the [API manual](../../backend/docs/API_USER_MANUAL.md) when unsure.

## Related documents

- [features/](features/README.md): one document per important feature (token refresh, guards, tables, CrudPage, theme and language) and the template for new ones
- Server side: `backend/docs/AUTHENTICATION.md`, `AUTHORIZATION.md`, `REDIS.md`
