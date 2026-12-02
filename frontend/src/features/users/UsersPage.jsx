import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CrudPage } from '@/components/data/CrudPage';
import { Select } from '@/components/ui';
import { API_PATHS, SCREEN_KEYS } from '@/config/constants';
import { useDepartmentOptions, useRoleOptions } from '@/features/lookups/useLookups';
import { createCrudApi } from '@/lib/crud';
import { useAppSelector } from '@/store/hooks';

import { ResetMfaButton } from './ResetMfaButton';
import { UserForm } from './UserForm';
import { useUserColumns } from './useUserColumns';

const api = createCrudApi(API_PATHS.users);

export const UsersPage = () => {
  const { t } = useTranslation();
  const columns = useUserColumns();
  const currentUserId = useAppSelector((state) => state.auth.profile?.user.id);
  const [departmentId, setDepartmentId] = useState('');
  const [roleId, setRoleId] = useState('');
  const departments = useDepartmentOptions();
  const roles = useRoleOptions();

  return (
    <CrudPage
      i18nPrefix="users"
      screenKey={SCREEN_KEYS.users}
      queryKey="users"
      path={API_PATHS.users}
      api={api}
      columns={columns}
      modalSize="lg"
      getRowLabel={(user) => user.fullName}
      canDeleteRow={(user) => user.id !== currentUserId} // the server rejects it too; this just hides a dead button
      filterParams={{ departmentId: departmentId || undefined, roleId: roleId || undefined }}
      renderFilters={() => (
        <>
          <Select
            aria-label={t('fields.department')}
            wrapperClassName="sm:w-52"
            placeholder={t('users.allDepartments')}
            options={departments.options}
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value)}
          />
          <Select
            aria-label={t('fields.role')}
            wrapperClassName="sm:w-52"
            placeholder={t('users.allRoles')}
            options={roles.options}
            value={roleId}
            onChange={(event) => setRoleId(event.target.value)}
          />
        </>
      )}
      renderRowActions={(user) => <ResetMfaButton user={user} />}
      renderForm={(props) => <UserForm {...props} />}
    />
  );
};

export default UsersPage;
