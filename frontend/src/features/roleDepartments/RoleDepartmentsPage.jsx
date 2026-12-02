import { CrudPage } from '@/components/data/CrudPage';
import { API_PATHS, SCREEN_KEYS } from '@/config/constants';
import { createCrudApi } from '@/lib/crud';

import { RoleDepartmentForm } from './RoleDepartmentForm';
import { useRoleDepartmentColumns } from './useRoleDepartmentColumns';

const api = createCrudApi(API_PATHS.roleDepartments);

export const RoleDepartmentsPage = () => {
  const columns = useRoleDepartmentColumns();

  return (
    <CrudPage
      i18nPrefix="roleDepartments"
      screenKey={SCREEN_KEYS.roleDepartments}
      queryKey="role-departments"
      path={API_PATHS.roleDepartments}
      api={api}
      columns={columns}
      allowEdit={false}
      modalSize="sm"
      getRowLabel={(row) => `${row.roleName} / ${row.departmentName}`}
      getDeleteParams={(row) => ({ role: row.roleName, department: row.departmentName })}
      canDeleteRow={(row) => row.userCount === 0}
      renderForm={(props) => <RoleDepartmentForm {...props} />}
    />
  );
};

export default RoleDepartmentsPage;
