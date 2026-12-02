import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge, Card, PageHeader } from '@/components/ui';
import { SCREEN_KEYS } from '@/config/constants';
import { SummaryCards } from '@/features/overview/SummaryCards';
import { useAppSelector } from '@/store/hooks';
import { NAV_ICONS } from '@/components/layout/navIcons';

export const DashboardPage = () => {
  const { t } = useTranslation();
  const profile = useAppSelector((state) => state.auth.profile);
  const canSeeSummary = Boolean(
    profile?.permissions[SCREEN_KEYS.dashboard]?.read || profile?.permissions[SCREEN_KEYS.overview]?.read,
  );
  const links = profile?.menu.filter((item) => item.screenKey !== SCREEN_KEYS.dashboard) ?? [];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={t('dashboard.greeting', { name: profile?.user.fullName ?? '' })}
        description={t('dashboard.subtitle')}
      />

      {canSeeSummary && <SummaryCards />}

      {links.length > 0 && (
        <section aria-labelledby="quick-links" className="flex flex-col gap-3">
          <h2 id="quick-links" className="text-lg font-semibold">
            {t('dashboard.quickLinks')}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {links.map((item) => {
              const Icon = NAV_ICONS[item.screenKey];
              const grant = profile?.permissions[item.screenKey];
              return (
                <Link
                  key={item.screenKey}
                  to={item.route}
                  className="group rounded-2xl focus-visible:outline-2 focus-visible:outline-brand-500"
                >
                  <Card className="flex items-center gap-4 p-4 transition-all group-hover:-translate-y-0.5 group-hover:border-brand-300 dark:group-hover:border-brand-500/50">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{t(item.nameKey)}</p>
                      <Badge variant={grant?.write ? 'success' : 'neutral'} className="mt-1">
                        {grant?.write ? t('dashboard.write') : t('dashboard.read')}
                      </Badge>
                    </div>
                    <ArrowRight
                      className="size-4 text-content-muted transition-transform group-hover:translate-x-1"
                      aria-hidden
                    />
                  </Card>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {profile && (
        <p className="text-sm text-content-muted">
          {t('dashboard.accessHint', { role: profile.user.roleName, department: profile.user.departmentName })}
        </p>
      )}
    </div>
  );
};

export default DashboardPage;
