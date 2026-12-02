import { CrudPage } from '@/components/data/CrudPage';
import { NamedEntityForm } from '@/components/data/NamedEntityForm';
import { API_PATHS, SCREEN_KEYS } from '@/config/constants';
import { createCrudApi } from '@/lib/crud';

import { useRoleColumns } from './useRoleColumns';

const api = createCrudApi(API_PATHS.roles);

export const RolesPage = () => {
  const columns = useRoleColumns();

  return (
    <CrudPage
      i18nPrefix="roles"
      screenKey={SCREEN_KEYS.roles}
      queryKey="roles"
      path={API_PATHS.roles}
      api={api}
      columns={columns}
      getRowLabel={(role) => role.name}
      canDeleteRow={(role) => !role.isSystem}
      renderForm={(props) => <NamedEntityForm {...props} lockedHintKey="roles.systemLocked" />}
    />
  );
};

export default RolesPage;
