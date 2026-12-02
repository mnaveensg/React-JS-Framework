# CrudPage: one reusable master screen

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |

## 1. Summary

`CrudPage` renders a complete master screen: title, create button, search, optional filters, the lazy table, a create/edit modal, a delete confirmation, toasts and permission handling. Users, Roles, Departments and Role mapping are each about 25 lines because they only supply columns, a form and an API path.

## 2. Why

"All code should be reusable". The four master screens would otherwise repeat the same few hundred lines; one tested component keeps behaviour, accessibility and styling identical and makes the next screen cheap.

## 3. How it works (user view)

Search box and filters on top, table below. With write access: **New ...** button, edit and delete icons per row. Create/edit opens a modal (bottom sheet on phones); save shows a success toast and refreshes the list. Delete asks for confirmation; server refusals (for example "still in use") appear as a toast.

## 4. How it works (technical view)

Inputs (props):

| Prop | Purpose |
| --- | --- |
| `i18nPrefix` | Namespace in the locale files: `<prefix>.title`, `.subtitle`, `.create`, `.createTitle`, `.editTitle`, `.deleteTitle`, `.deleteMessage`, `.created`, `.updated`, `.deleted`, `.searchPlaceholder` |
| `screenKey` | Screen whose `write` permission shows the buttons |
| `queryKey`, `path` | React Query root key and the list endpoint |
| `api` | `createCrudApi(path)`: `create`, `update`, `remove` |
| `columns` | `DataTable` columns |
| `renderForm(props)` | Returns the form; receives `{ initial, onSubmit, onCancel, isSubmitting, serverError }` |
| `getRowLabel`, `getDeleteParams` | Text for aria labels and the delete message |
| `renderFilters`, `filterParams` | Extra filter controls and the query params they set |
| `allowEdit`, `canEditRow`, `canDeleteRow` | Hide edit, or buttons for particular rows (system role, mapping in use) |
| `modalSize` | `sm`, `md`, `lg` |

Behaviour:

- Data via `useInfiniteList` with the debounced search and `filterParams`.
- Saving uses `useMutation` (create when no row is being edited, otherwise update). On success it invalidates the list roots (`users`, `roles`, `departments`, `role-departments`), the dropdown lookups (`lookups`) and the overview counts, shows a toast and closes the modal. Failures leave the modal open and pass `serverError` to the form, which shows it and maps field errors (`useApplyFieldErrors`).
- Delete uses a second mutation behind `ConfirmDialog`.
- The modal cannot be closed while saving (`busy`).

Forms are separate: react-hook-form + a zod schema built from `t` (so messages are translated). `NamedEntityForm` serves roles and departments; `UserForm` and `RoleDepartmentForm` are specific.

## 5. Where the code is

| Area | File |
| --- | --- |
| Component | `src/components/data/CrudPage.jsx` |
| Table | `src/components/data/DataTable.jsx` |
| Form helpers | `src/components/data/FormParts.jsx`, `src/hooks/useApplyFieldErrors.js` |
| Shared form | `src/components/data/NamedEntityForm.jsx` |
| API helper | `src/lib/crud.js` |
| Example screens | `src/features/roles`, `departments`, `users`, `roleDepartments` |

## 6. Permissions

Create/edit/delete controls require `write` on `screenKey`. The API checks again.

## 7. Translations and accessibility

Every string comes from `<i18nPrefix>.*` plus `common.*`, `fields.*`, `validation.*`, `errors.*`. Icon buttons have `aria-label` ("Edit Jane", "Delete Jane"); the modal traps nothing but restores focus on close and closes on Escape.

## 8. Recipe

See "Recipe: add a master screen" in `docs/CODING_GUIDE.md`.

## 9. Testing and verification

For a new screen: create, edit, delete, duplicate name (409 shows "That value already exists"), invalid field, read-only user (no buttons), empty list, API failure while loading.

## 10. Known limits and future work

- Edit and delete operate on one row; bulk actions are not included.
- Optimistic updates are not used: the list refreshes after the server confirms.
- Unsaved-changes warning on closing the modal is not implemented.
