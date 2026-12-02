import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui';

export const StatusBadge = ({ isActive }) => {
  const { t } = useTranslation();
  return (
    <Badge variant={isActive ? 'success' : 'neutral'}>{isActive ? t('common.active') : t('common.inactive')}</Badge>
  );
};

/** Primary cell: bold title with a muted second line. */
export const TitleCell = ({ title, subtitle, badge }) => (
  <div className="min-w-0">
    <p className="flex items-center gap-2 text-sm font-medium text-content">
      <span className="truncate">{title}</span>
      {badge}
    </p>
    {subtitle !== undefined && <p className="truncate text-xs text-content-muted">{subtitle || '—'}</p>}
  </div>
);
