# Lazy, virtualised tables

| | |
| --- | --- |
| Status | Done |
| Last updated | 2026-11-30 |
| Backend counterpart | `backend/docs/features/cursor-pagination.md` |

## 1. Summary

Tables load data page by page as the user scrolls and draw only the rows that are visible. A list of millions of rows scrolls as smoothly as one with ten.

## 2. Why

Loading every row would be slow, memory hungry and impossible for big tables; rendering thousands of DOM rows freezes the browser. The requirement was lazy loading and "no lagging".

## 3. How it works (user view)

- The first rows appear immediately (skeleton rows while loading).
- Scrolling near the end loads the next page automatically; a "Loading more..." row shows while it loads.
- A footer shows "270 of 5000 loaded".
- Searching or filtering restarts the list from the top; typing is debounced (350 ms).
- If a page fails to load, a **Try again** button appears instead of retrying endlessly.
- On narrow screens secondary columns are hidden.

## 4. How it works (technical view)

Two parts work together:

1. **Data**: `useInfiniteList` wraps TanStack Query's `useInfiniteQuery`. Each page request sends `limit` and, after the first page, `cursor` (the previous response's `nextCursor`). Empty filters are dropped. Pages are flattened into `rows`; `total` comes from the first page.
2. **Rendering**: `DataTable` uses TanStack Virtual with a fixed row height (`TABLE_ROW_HEIGHT`, 60 px). Rows are absolutely positioned inside a container whose height equals all rows, so the scrollbar is realistic while only about 20-30 rows exist in the DOM (plus overscan of 8). One extra virtual slot at the end shows the loader. An effect requests the next page when the last visible index reaches the end of the loaded rows, unless a request is running or the last one failed.

Details:

- The table container has a maximum height and its own scroll; the header row is sticky.
- Columns use flex classes: `className` sets width (`w-28 shrink-0`, `flex-2 min-w-48`), `hideBelow: 'md'` hides a column under that breakpoint (`max-md:hidden`).
- `renderActions(row)` adds the right-hand action column (only given when the user can write).
- Accessibility: `role="table"`, `row`, `columnheader`, `cell`, `aria-rowcount`, `aria-rowindex`.
- Rows have a fixed height, so cell content must truncate (use `truncate`), not wrap.

## 5. Where the code is

| Area | File |
| --- | --- |
| Table | `src/components/data/DataTable.jsx` |
| Paged data hook | `src/hooks/useInfiniteList.js` |
| Debounce | `src/hooks/useDebouncedValue.js` |
| Page size and row height | `PAGE_SIZE`, `TABLE_ROW_HEIGHT`, `SEARCH_DEBOUNCE_MS` in `src/config/constants.js` |
| Audit columns | `src/components/data/useAuditColumns.jsx`, `Stamp.jsx` |

## 6. Permissions

The table itself is permission-agnostic; screens decide which rows the API returns and whether `renderActions` is passed.

## 7. Translations and accessibility

`table.empty`, `table.emptyHint`, `table.loadError`, `table.loadingMore`, `table.total`, `table.loaded`, `common.retry`, `common.actions`.

## 8. Using it in a new screen

```jsx
const list = useInfiniteList({ queryKey: ['things'], path: API_PATHS.things, params: { search } });

<DataTable
  ariaLabel={t('things.title')}
  columns={columns}
  rows={list.rows}
  total={list.total}
  isLoading={list.isLoading}
  isError={list.isError}
  onRetry={() => void list.refetch()}
  hasNextPage={list.hasNextPage}
  isFetchingNextPage={list.isFetchingNextPage}
  nextPageFailed={list.isNextPageError}
  fetchNextPage={() => void list.fetchNextPage()}
/>
```

(Most screens should use `CrudPage`, which already does this.) Every row object needs a unique `id`.

## 9. Testing and verification

Open Users against a database with thousands of rows: scroll quickly to the bottom several times; the footer count grows, scrolling stays smooth, and in the browser's Elements panel only a few dozen row elements exist. Cut the network in the dev tools while scrolling: the "Try again" button appears.

## 10. Known limits and future work

- The list keeps every loaded page in memory. For extremely long sessions add `maxPages` with a previous-page cursor.
- Fixed row height; variable-height rows would need measured virtualisation.
- No client-side column sorting: the API orders by newest first (see the backend document).
