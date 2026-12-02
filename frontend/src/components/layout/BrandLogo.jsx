import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { ROUTES } from '@/config/constants';

export const BrandLogo = ({ collapsed = false, to = ROUTES.home, className }) => {
  const { t } = useTranslation();
  return (
    <Link to={to} className={cn('flex items-center gap-2.5 rounded-xl', className)}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-brand-500 to-violet-600 text-white shadow-sm">
        <ShieldCheck className="size-5" aria-hidden />
      </span>
      {!collapsed && (
        <span className="truncate text-base font-bold tracking-tight text-content">{t('common.appName')}</span>
      )}
    </Link>
  );
};
