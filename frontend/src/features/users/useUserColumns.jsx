import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '@/components/data/cells';
import { useAuditColumns } from '@/components/data/useAuditColumns';

import { Avatar, Badge } from '@/components/ui';
import { formatDateTime } from '@/lib/format';

export const useUserColumns = () => {
  const { t, i18n } = useTranslation();
  const auditColumns = useAuditColumns();
  const locale = i18n.language;

  return useMemo(
    () => [
      {
        key: 'user',
        header: t('fields.fullName'),
        className: 'flex-[2] min-w-800',
        sortable: true,
        sortValue: (row) => row.fullName,
        tooltip: (row) => `${row.fullName} (@${row.username})`,
        cell: (row) => (
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={row.fullName} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-content">{row.fullName}</p>
              <p className="truncate text-xs text-content-muted">@{row.username}</p>
            </div>
          </div>
        ),
      },
      {
        key: 'email',
        header: t('fields.email'),
        className: 'flex-[2] min-w-72',
        hideBelow: 'lg',
        sortable: true,
        tooltip: (row) => row.email,
        cell: (row) => <span className="truncate">{row.email}</span>,
      },
      {
        key: 'department',
        header: t('fields.department'),
        className: 'flex-1 min-w-56',
        hideBelow: 'md',
        sortable: true,
        sortKey: 'departmentName',
        tooltip: (row) => row.departmentName,
        cell: (row) => <span className="truncate">{row.departmentName}</span>,
      },
      {
        key: 'role',
        header: t('fields.role'),
        className: 'flex-1 min-w-48',
        hideBelow: 'sm',
        sortable: true,
        sortKey: 'roleName',
        tooltip: (row) => row.roleName,
        cell: (row) => <span className="truncate">{row.roleName}</span>,
      },
      {
        key: 'status',
        header: t('common.status'),
        className: 'w-10 shrink-0',
        hideBelow: 'sm',
        sortable: true,
        cell: (row) => <StatusBadge isActive={row.isActive} />,
      },
      {
        key: 'mfa',
        header: t('fields.mfa'),
        className: 'w-32 shrink-0',
        hideBelow: 'lg',
        sortable: true,
        sortKey: 'mfaEnrolled',
        csv: (row) => (row.mfaEnrolled ? t('users.mfaEnrolled') : t('users.mfaNotEnrolled')),
        cell: (row) => (
          <Badge variant={row.mfaEnrolled ? 'success' : 'neutral'}>
            {row.mfaEnrolled ? t('users.mfaEnrolled') : t('users.mfaNotEnrolled')}
          </Badge>
        ),
      },
      {
        key: 'lastLogin',
        header: t('fields.lastLogin'),
        className: 'w-30 shrink-0',
        hideBelow: 'xl',
        cell: (row) => (
          <span className="truncate text-content-muted">
            {row.lastLoginAt ? formatDateTime(row.lastLoginAt, locale) : t('fields.never')}
          </span>
        ),
      },
      ...auditColumns,
    ],
    [t, locale, auditColumns],
  );
};
