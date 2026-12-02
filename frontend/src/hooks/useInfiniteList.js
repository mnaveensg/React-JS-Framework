import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { PAGE_SIZE } from '@/config/constants';
import { apiGetPage } from '@/lib/http';

const dropEmpty = (params) =>
  Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ''));

/** Cursor-paginated list: pages are fetched on demand as the user scrolls, never all at once. */
export const useInfiniteList = ({ queryKey, path, params = {}, enabled = true }) => {
  const filters = dropEmpty(params);

  const query = useInfiniteQuery({
    queryKey: [...queryKey, filters],
    initialPageParam: undefined,
    queryFn: ({ pageParam, signal }) =>
      apiGetPage(path, { ...filters, limit: PAGE_SIZE, ...(pageParam ? { cursor: pageParam } : {}) }, signal),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled,
  });

  const rows = useMemo(() => query.data?.pages.flatMap((page) => page.items) ?? [], [query.data]);

  return {
    rows,
    total: query.data?.pages[0]?.total,
    isLoading: query.isPending && query.fetchStatus !== 'idle',
    isError: query.isError,
    error: query.error,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    isNextPageError: query.isFetchNextPageError,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
  };
};
