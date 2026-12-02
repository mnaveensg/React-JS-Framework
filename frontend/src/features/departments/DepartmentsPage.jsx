import { CrudPage } from '@/components/data/CrudPage';
import { NamedEntityForm } from '@/components/data/NamedEntityForm';
import { API_PATHS, SCREEN_KEYS } from '@/config/constants';
import { createCrudApi } from '@/lib/crud';

import { useDepartmentColumns } from './useDepartmentColumns';

const api = createCrudApi(API_PATHS.departments);

export const DepartmentsPage = () => {
  const columns = useDepartmentColumns();

  return (
    <CrudPage
      i18nPrefix="departments"
      screenKey={SCREEN_KEYS.departments}
      queryKey="departments"
      path={API_PATHS.departments}
      api={api}
      columns={columns}
      getRowLabel={(department) => department.name}
      renderForm={(props) => <NamedEntityForm {...props} />}
    />
  );
};

export default DepartmentsPage;
