import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/DataTable';
import { PageHeader, SearchInput, Tabs } from '@/components/ui';
import { API_PATHS, SEARCH_DEBOUNCE_MS } from '@/config/constants';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useInfiniteList } from '@/hooks/useInfiniteList';

import { useDepartmentColumns } from '../departments/useDepartmentColumns';
import { useRoleColumns } from '../roles/useRoleColumns';
import { useRoleDepartmentColumns } from '../roleDepartments/useRoleDepartmentColumns';
import { useUserColumns } from '../users/useUserColumns';
import { SummaryCards } from './SummaryCards';

/** Same lazy table as the master screens, without any edit controls. Only the visible tab is mounted and fetched. */
const ReadOnlyList = ({ queryKey, path, search, ariaLabel, columns }) => {
  const list = useInfiniteList({ queryKey: [queryKey], path, params: { search } });

  return (
    <DataTable
      ariaLabel={ariaLabel}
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
  );
};

export const OverviewPage = () => {
  const { t } = useTranslation();
  const [tab, setTab] = useState('users');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);

  const userColumns = useUserColumns();
  const roleColumns = useRoleColumns();
  const departmentColumns = useDepartmentColumns();
  const mappingColumns = useRoleDepartmentColumns();

  const tabs = [
    { id: 'users', label: t('overview.tabs.users') },
    { id: 'roles', label: t('overview.tabs.roles') },
    { id: 'departments', label: t('overview.tabs.departments') },
    { id: 'mappings', label: t('overview.tabs.mappings') },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('overview.title')} description={t('overview.subtitle')} />
      <SummaryCards />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs tabs={tabs} value={tab} onChange={setTab} ariaLabel={t('overview.title')} />
        <SearchInput value={search} onValueChange={setSearch} placeholder={t('common.search')} />
      </div>

      {tab === 'users' && (
        <ReadOnlyList
          queryKey="users"
          path={API_PATHS.users}
          search={debouncedSearch}
          columns={userColumns}
          ariaLabel={t('overview.tabs.users')}
        />
      )}
      {tab === 'roles' && (
        <ReadOnlyList
          queryKey="roles"
          path={API_PATHS.roles}
          search={debouncedSearch}
          columns={roleColumns}
          ariaLabel={t('overview.tabs.roles')}
        />
      )}
      {tab === 'departments' && (
        <ReadOnlyList
          queryKey="departments"
          path={API_PATHS.departments}
          search={debouncedSearch}
          columns={departmentColumns}
          ariaLabel={t('overview.tabs.departments')}
        />
      )}
      {tab === 'mappings' && (
        <ReadOnlyList
          queryKey="role-departments"
          path={API_PATHS.roleDepartments}
          search={debouncedSearch}
          columns={mappingColumns}
          ariaLabel={t('overview.tabs.mappings')}
        />
      )}
    </div>
  );
};

export default OverviewPage;
