import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Stamp } from '@/components/data/Stamp';

import { Badge } from '@/components/ui';

export const useRoleDepartmentColumns = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;

  return useMemo(
    () => [
      {
        key: 'role',
        header: t('fields.role'),
        className: 'flex-1 min-w-48',
        sortable: true,
        sortKey: 'roleName',
        tooltip: (row) => row.roleName,
        cell: (row) => <span className="truncate font-medium">{row.roleName}</span>,
      },
      {
        key: 'department',
        header: t('fields.department'),
        className: 'flex-1 min-w-56',
        sortable: true,
        sortKey: 'departmentName',
        tooltip: (row) => row.departmentName,
        cell: (row) => <span className="truncate">{row.departmentName}</span>,
      },
      {
        key: 'users',
        header: t('fields.users'),
        className: 'w-24 shrink-0',
        hideBelow: 'md',
        cell: (row) => <Badge variant={row.userCount > 0 ? 'brand' : 'neutral'}>{row.userCount}</Badge>,
      },
      {
        key: 'created',
        header: t('fields.createdBy'),
        className: 'w-36 shrink-0',
        hideBelow: 'xl',
        tooltip: (row) => [row.createdBy, row.createdAt].filter(Boolean).join(' · '),
        cell: (row) => <Stamp by={row.createdBy} at={row.createdAt} locale={locale} />,
      },
    ],
    [t, locale],
  );
};
