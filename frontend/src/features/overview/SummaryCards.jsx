import { Building2, Link2, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, Skeleton } from '@/components/ui';
import { API_PATHS } from '@/config/constants';
import { apiGet } from '@/lib/http';
import { formatNumber } from '@/lib/format';

const STATS = [
  { key: 'users', icon: Users, tone: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300' },
  {
    key: 'activeUsers',
    icon: UserCheck,
    tone: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  { key: 'roles', icon: ShieldCheck, tone: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300' },
  { key: 'departments', icon: Building2, tone: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300' },
  { key: 'mappings', icon: Link2, tone: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' },
];

/** Headline counts shared by the dashboard and the overview screen. */
export const SummaryCards = () => {
  const { t, i18n } = useTranslation();
  const summary = useQuery({
    queryKey: ['overview', 'summary'],
    queryFn: ({ signal }) => apiGet(API_PATHS.overviewSummary, undefined, signal),
  });

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
      {STATS.map(({ key, icon: Icon, tone }) => (
        <Card key={key} className="flex flex-col gap-3 p-4">
          <span className={`flex size-10 items-center justify-center rounded-xl ${tone}`}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div>
            {summary.isPending ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <p className="text-2xl font-bold tracking-tight text-content">
                {summary.data ? formatNumber(summary.data[key], i18n.language) : '—'}
              </p>
            )}
            <p className="text-xs text-content-muted sm:text-sm">{t(`dashboard.stats.${key}`)}</p>
          </div>
        </Card>
      ))}
    </div>
  );
};
