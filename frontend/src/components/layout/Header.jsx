import { Menu, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setMobileSidebarOpen, toggleSidebarCollapsed } from '@/store/slices/uiSlice';
import { LanguageSwitcher } from './LanguageSwitcher';
import { TriggerButton } from './MenuParts';
import { NotificationBell } from './NotificationBell';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

// No backdrop-blur here: it would make this header the containing block for the fixed notification panel on phones.
export const Header = ({ onOpenPalette }) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector((state) => state.ui.sidebarCollapsed);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 sm:px-6">
      <TriggerButton
        label={t('nav.openMenu')}
        className="lg:hidden"
        onClick={() => dispatch(setMobileSidebarOpen(true))}
      >
        <Menu className="size-5" />
      </TriggerButton>
      <TriggerButton
        label={collapsed ? t('nav.expand') : t('nav.collapse')}
        className="max-lg:hidden"
        onClick={() => dispatch(toggleSidebarCollapsed())}
      >
        {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
      </TriggerButton>

      <button
        type="button"
        onClick={onOpenPalette}
        aria-label={t('commandPalette.title')}
        className="ml-2 hidden h-10 w-64 items-center gap-2 rounded-xl border border-line bg-surface-muted px-3 text-sm text-content-muted transition-colors hover:text-content md:flex"
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left">{t('commandPalette.placeholder')}</span>
        <kbd className="rounded-md border border-line bg-surface px-1.5 text-xs">Ctrl K</kbd>
      </button>

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <TriggerButton label={t('commandPalette.title')} className="md:hidden" onClick={onOpenPalette}>
          <Search className="size-5" />
        </TriggerButton>
        <LanguageSwitcher />
        <ThemeToggle />
        <NotificationBell />
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden />
        <UserMenu />
      </div>
    </header>
  );
};
