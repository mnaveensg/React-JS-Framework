import { LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Avatar, Popover } from '@/components/ui';
import { useSignOut } from '@/features/auth/useSignOut';
import { useAppSelector } from '@/store/hooks';
import { MenuButton } from './MenuParts';

export const UserMenu = () => {
  const { t } = useTranslation();
  const user = useAppSelector((state) => state.auth.profile?.user);
  const signOut = useSignOut();
  if (!user) return null;

  return (
    <Popover
      renderTrigger={({ open, toggle }) => (
        <button
          type="button"
          onClick={toggle}
          aria-label={t('userMenu.open')}
          aria-haspopup="true"
          aria-expanded={open}
          className="flex items-center gap-2.5 rounded-xl p-1 pr-2 transition-colors hover:bg-surface-muted sm:pr-3"
        >
          <Avatar name={user.fullName} />
          <span className="hidden min-w-0 text-left md:block">
            <span className="block max-w-36 truncate text-sm font-medium leading-4">{user.fullName}</span>
            <span className="block max-w-36 truncate text-xs text-content-muted">{user.roleName}</span>
          </span>
        </button>
      )}
      panelClassName="w-64 p-1.5"
    >
      <div className="border-b border-line px-3 py-3">
        <p className="text-xs text-content-muted">{t('userMenu.signedInAs')}</p>
        <p className="truncate text-sm font-semibold">{user.fullName}</p>
        <p className="truncate text-xs text-content-muted">{user.email}</p>
        <p className="mt-1 truncate text-xs text-content-muted">
          {user.roleName} · {user.departmentName}
        </p>
      </div>
      <div className="pt-1.5">
        <MenuButton
          onClick={() => void signOut()}
          className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
        >
          <LogOut className="size-4" />
          {t('common.signOut')}
        </MenuButton>
      </div>
    </Popover>
  );
};
