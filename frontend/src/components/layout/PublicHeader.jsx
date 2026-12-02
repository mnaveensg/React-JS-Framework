import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui';
import { ROUTES } from '@/config/constants';
import { useAppSelector } from '@/store/hooks';
import { BrandLogo } from './BrandLogo';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';

/** Top bar for pages shown before sign-in (home, login). */
export const PublicHeader = ({ showAuthButton = true }) => {
  const { t } = useTranslation();
  const isAuthenticated = useAppSelector((state) => state.auth.status === 'authenticated');

  return (
    <header className="relative z-10 mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
      <BrandLogo />
      <div className="flex items-center gap-1 sm:gap-2">
        <LanguageSwitcher />
        <ThemeToggle />
        {showAuthButton && (
          <Link to={isAuthenticated ? ROUTES.app : ROUTES.login} className="ml-1">
            <Button size="md">{isAuthenticated ? t('home.ctaSecondary') : t('home.ctaPrimary')}</Button>
          </Link>
        )}
      </div>
    </header>
  );
};
