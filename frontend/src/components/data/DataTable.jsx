import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, ArrowUpDown, Inbox } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { TABLE_ROW_HEIGHT } from '@/config/constants';
import { cn } from '@/lib/cn';
import { Button, EmptyState, ErrorState, Skeleton, Spinner } from '@/components/ui';

// Columns are hidden below a breakpoint so tables stay readable on phones without horizontal scrolling.
const HIDE_BELOW = {
  sm: 'max-sm:hidden',
  md: 'max-md:hidden',
  lg: 'max-lg:hidden',
  xl: 'max-xl:hidden',
};

const SKELETON_ROWS = 8;
const OVERSCAN_ROWS = 8;
const ACTIONS_COLUMN = 'w-20 shrink-0 justify-end';

const cellClass = (column) =>
  cn(
    'flex min-w-0 items-center overflow-hidden px-4',
    column.className ?? 'flex-1',
    column.hideBelow && HIDE_BELOW[column.hideBelow],
  );

const formatHeaderLabel = (label) =>
  String(label)
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/^\p{L}/u, (letter) => letter.toLocaleUpperCase()))
    .join(' ');

const headerLabelWords = (label) => String(label).trim().split(/\s+/);
const columnStyle = (column) => {
  const label = column.header ?? '';
  const longestWordLength = Math.max(1, ...headerLabelWords(label).map((word) => Array.from(word).length));
  return { minWidth: `calc(${longestWordLength}ch + ${column.sortable ? '3.75rem' : '2rem'})` };
};

/**
 * Windowed table with infinite loading. Only the rows in (or near) the viewport are in the DOM, and the next page is
 * requested when the user scrolls close to the end, so it stays smooth with very large datasets.
 */
export const DataTable = ({
  columns,
  rows,
  ariaLabel,
  isLoading,
  isError = false,
  onRetry,
  hasNextPage,
  isFetchingNextPage,
  nextPageFailed = false,
  fetchNextPage,
  total,
  renderActions,
  emptyTitle,
  emptyDescription,
  rowHeight = TABLE_ROW_HEIGHT,
  sort,
  onSortChange,
}) => {
  const { t } = useTranslation();
  const scrollRef = useRef(null);

  const toggleSort = (column) => {
    if (!column.sortable || !onSortChange) return;
    const key = column.sortKey ?? column.key;
    const nextDirection = sort?.key === key && sort.direction === 'asc' ? 'desc' : 'asc';
    onSortChange({ key, direction: nextDirection });
  };

  // TanStack Virtual returns unmemoisable functions; the React Compiler lint rule only warns that it skips this component.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length + (hasNextPage ? 1 : 0), // one extra slot renders the "loading more" row
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: OVERSCAN_ROWS,
  });
  const virtualRows = virtualizer.getVirtualItems();
  const lastVisibleIndex = virtualRows[virtualRows.length - 1]?.index ?? -1;

  useEffect(() => {
    if (lastVisibleIndex >= rows.length - 1 && hasNextPage && !isFetchingNextPage && !nextPageFailed) {
      fetchNextPage();
    }
  }, [lastVisibleIndex, rows.length, hasNextPage, isFetchingNextPage, nextPageFailed, fetchNextPage]);

  const header = (
    <div
      role="row"
      className="sticky top-0 z-10 flex min-h-11 items-stretch border-b border-line bg-surface-muted text-xs font-semibold text-content-muted"
    >
      {columns.map((column) => {
        const label = formatHeaderLabel(column.header);
        const canWrap = headerLabelWords(label).length > 1;
        return (
          <div
            key={column.key}
            role="columnheader"
            className={cn(cellClass(column), 'py-2')}
            style={columnStyle(column)}
          >
            {column.sortable && onSortChange ? (
              <button
                type="button"
                className="flex min-w-0 max-w-full items-center gap-1.5 rounded text-left leading-4 outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                onClick={() => toggleSort(column)}
                aria-label={`${label}: ${t(sort?.key === (column.sortKey ?? column.key) && sort.direction === 'asc' ? 'table.sortDescending' : 'table.sortAscending')}`}
                title={label}
              >
                <span className={canWrap ? 'whitespace-normal break-normal text-left' : 'whitespace-nowrap'}>
                  {label}
                </span>
                {sort?.key === (column.sortKey ?? column.key) ? (
                  sort.direction === 'asc' ? (
                    <ArrowUp className="size-3.5 shrink-0" aria-hidden />
                  ) : (
                    <ArrowDown className="size-3.5 shrink-0" aria-hidden />
                  )
                ) : (
                  <ArrowUpDown className="size-3.5 shrink-0 opacity-45" aria-hidden />
                )}
              </button>
            ) : (
              <span
                className={cn('leading-4', canWrap ? 'whitespace-normal break-normal' : 'whitespace-nowrap')}
                title={label}
              >
                {label}
              </span>
            )}
          </div>
        );
      })}
      {renderActions && (
        <div role="columnheader" className={cn(cellClass({ className: ACTIONS_COLUMN }), 'py-2')}>
          <span className="whitespace-nowrap leading-4" title={formatHeaderLabel(t('common.actions'))}>
            {formatHeaderLabel(t('common.actions'))}
          </span>
        </div>
      )}
    </div>
  );

  let body;
  if (isLoading) {
    body = (
      <div>
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <div key={index} className="flex items-center border-b border-line" style={{ height: rowHeight }}>
            {columns.map((column) => (
              <div key={column.key} className={cellClass(column)} style={columnStyle(column)}>
                <Skeleton className="h-4 w-3/4" />
              </div>
            ))}
            {renderActions && <div className={cellClass({ className: ACTIONS_COLUMN })} />}
          </div>
        ))}
      </div>
    );
  } else if (isError) {
    body = <ErrorState title={t('table.loadError')} onRetry={onRetry} />;
  } else if (rows.length === 0) {
    body = (
      <EmptyState
        icon={<Inbox className="size-7" />}
        title={emptyTitle ?? t('table.empty')}
        description={emptyDescription ?? t('table.emptyHint')}
      />
    );
  } else {
    body = (
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualRows.map((virtualRow) => {
          const row = rows[virtualRow.index];
          const positioning = { height: virtualRow.size, transform: `translateY(${virtualRow.start}px)` };

          if (!row) {
            return (
              <div
                key="loader"
                role="row"
                className="absolute left-0 top-0 flex w-full items-center justify-center gap-2 text-sm text-content-muted"
                style={positioning}
              >
                {nextPageFailed ? (
                  <Button size="sm" variant="outline" onClick={fetchNextPage}>
                    {t('common.retry')}
                  </Button>
                ) : (
                  <>
                    <Spinner className="size-4" /> {t('table.loadingMore')}
                  </>
                )}
              </div>
            );
          }

          return (
            <div
              key={row.id}
              role="row"
              aria-rowindex={virtualRow.index + 2}
              className="absolute left-0 top-0 flex w-full items-center border-b border-line text-sm transition-colors hover:bg-surface-muted/60"
              style={positioning}
            >
              {columns.map((column) => (
                <div
                  key={column.key}
                  role="cell"
                  className={cellClass(column)}
                  style={columnStyle(column)}
                  title={column.tooltip?.(row)}
                >
                  {column.cell(row)}
                </div>
              ))}
              {renderActions && (
                <div role="cell" className={cellClass({ className: ACTIONS_COLUMN })}>
                  {renderActions(row)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      <div role="table" aria-label={ariaLabel} aria-rowcount={total ?? rows.length + 1}>
        <div ref={scrollRef} className="scrollbar-thin max-h-[calc(100dvh-20rem)] min-h-72 overflow-auto">
          {header}
          {body}
        </div>
      </div>
      {!isLoading && !isError && rows.length > 0 && (
        <div className="border-t border-line bg-surface-muted/50 px-4 py-2 text-xs text-content-muted">
          {total === undefined
            ? t('table.total', { count: rows.length })
            : t('table.loaded', { loaded: rows.length, total })}
        </div>
      )}
    </div>
  );
};
