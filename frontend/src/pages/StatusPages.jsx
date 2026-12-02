import { Compass, ShieldOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState } from '@/components/ui';
import { ROUTES } from '@/config/constants';

export const NotFoundPage = () => {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[60dvh] items-center justify-center">
      <EmptyState
        icon={<Compass className="size-7" />}
        title={t('notFound.title')}
        description={t('notFound.message')}
        action={
          <Link to={ROUTES.app}>
            <Button>{t('common.backToHome')}</Button>
          </Link>
        }
      />
    </div>
  );
};

export const ForbiddenPage = () => {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[60dvh] items-center justify-center">
      <EmptyState
        icon={<ShieldOff className="size-7" />}
        title={t('forbidden.title')}
        description={t('forbidden.message')}
      />
    </div>
  );
};
