import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { Breadcrumbs } from '@/components/ui';
import { ROUTES } from '@/config/constants';
import { useAppSelector } from '@/store/hooks';

const GROUP_LABEL_KEYS = { main: 'nav.groupMain', admin: 'nav.groupAdmin' };

/** Trail built from the permitted menu, so it never shows a screen the user cannot open. Hidden on the dashboard. */
export const AppBreadcrumbs = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const menu = useAppSelector((state) => state.auth.profile?.menu);
  const current = menu?.find((item) => item.route === pathname);
  if (!current || current.route === ROUTES.dashboard) return null;

  return (
    <Breadcrumbs
      ariaLabel={t('nav.breadcrumbs')}
      className="mb-4"
      items={[
        { label: t('nav.dashboard'), to: ROUTES.dashboard },
        { label: t(GROUP_LABEL_KEYS[current.menuGroup]) },
        { label: t(current.nameKey) },
      ]}
    />
  );
};
