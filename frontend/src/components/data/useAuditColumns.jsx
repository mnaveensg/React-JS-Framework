import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { Stamp } from './Stamp';

/** "Created by/at" and "Updated by/at" columns, identical on every master screen. */
export const useAuditColumns = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;

  return useMemo(
    () => [
      {
        key: 'created',
        header: t('fields.createdBy'),
        className: 'w-36 shrink-0',
        hideBelow: 'xl',
        tooltip: (row) => [row.createdBy, row.createdAt].filter(Boolean).join(' · '),
        cell: (row) => <Stamp by={row.createdBy} at={row.createdAt} locale={locale} />,
      },
      {
        key: 'updated',
        header: t('fields.updatedBy'),
        className: 'w-36 shrink-0',
        hideBelow: 'xl',
        tooltip: (row) => [row.updatedBy, row.updatedAt].filter(Boolean).join(' · '),
        cell: (row) => <Stamp by={row.updatedBy} at={row.updatedAt} locale={locale} />,
      },
    ],
    [t, locale],
  );
};
