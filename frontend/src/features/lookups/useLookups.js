import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { API_PATHS } from '@/config/constants';
import { apiGet } from '@/lib/http';

const LOOKUP_STALE_MS = 60_000;
// Root key shared with CrudPage so create/edit/delete anywhere refreshes the dropdowns.
const LOOKUP_KEY = 'lookups';

const toItems = (options) => (options ?? []).map((option) => ({ value: option.id, label: option.name }));

export const useDepartmentOptions = () => {
  const query = useQuery({
    queryKey: [LOOKUP_KEY, 'departments'],
    queryFn: ({ signal }) => apiGet(API_PATHS.departmentOptions, undefined, signal),
    staleTime: LOOKUP_STALE_MS,
  });
  return { ...query, options: useMemo(() => toItems(query.data), [query.data]) };
};

/** Roles mapped to a department. Without a department it lists every active role. */
export const useRoleOptions = (departmentId) => {
  const query = useQuery({
    queryKey: [LOOKUP_KEY, 'roles', departmentId ?? null],
    queryFn: ({ signal }) => apiGet(API_PATHS.roleOptions, { departmentId }, signal),
    staleTime: LOOKUP_STALE_MS,
  });
  return { ...query, options: useMemo(() => toItems(query.data), [query.data]) };
};
