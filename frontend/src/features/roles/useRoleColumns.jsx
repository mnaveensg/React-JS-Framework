import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui';
import { StatusBadge, TitleCell } from '@/components/data/cells';
import { useAuditColumns } from '@/components/data/useAuditColumns';

export const useRoleColumns = () => {
  const { t } = useTranslation();
  const auditColumns = useAuditColumns();

  return useMemo(
    () => [
      {
        key: 'name',
        header: t('fields.name'),
        className: 'flex-2 min-w-64',
        sortable: true,
        tooltip: (row) => (row.description ? `${row.name} — ${row.description}` : row.name),
        cell: (row) => (
          <TitleCell
            title={row.name}
            subtitle={row.description}
            badge={row.isSystem && <Badge variant="brand">{t('common.system')}</Badge>}
          />
        ),
      },
      {
        key: 'status',
        header: t('common.status'),
        className: 'w-28 shrink-0',
        sortable: true,
        sortKey: 'isActive',
        cell: (row) => <StatusBadge isActive={row.isActive} />,
      },
      {
        key: 'users',
        header: t('fields.users'),
        className: 'w-24 shrink-0',
        hideBelow: 'md',
        cell: (row) => row.userCount,
      },
      {
        key: 'departments',
        header: t('fields.departments'),
        className: 'w-28 shrink-0',
        hideBelow: 'lg',
        cell: (row) => row.departmentCount,
      },
      ...auditColumns,
    ],
    [t, auditColumns],
  );
};
