import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './errors';

const STALE_TIME_MS = 30_000;
const MAX_RETRIES = 2;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: STALE_TIME_MS,
      refetchOnWindowFocus: false,
      // 4xx answers will not change by asking again; only retry transient failures.
      retry: (failureCount, error) =>
        !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failureCount < MAX_RETRIES,
    },
  },
});
