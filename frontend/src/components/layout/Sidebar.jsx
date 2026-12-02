import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '@/config/constants';
import { cn } from '@/lib/cn';
import { useAppSelector } from '@/store/hooks';

import { BrandLogo } from './BrandLogo';
import { NAV_ICONS } from './navIcons';

const GROUP_LABEL_KEYS = { main: 'nav.groupMain', admin: 'nav.groupAdmin' };
const GROUP_ORDER = ['main', 'admin'];

/** Menu built from the permissions returned at sign-in: a screen the role cannot read never appears. */
export const SidebarContent = ({ collapsed, onNavigate }) => {
  const { t } = useTranslation();
  const menu = useAppSelector((state) => state.auth.profile?.menu);
  const [openGroups, setOpenGroups] = useState(() => Object.fromEntries(GROUP_ORDER.map((group) => [group, true])));

  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: (menu ?? []).filter((item) => item.menuGroup === group).sort((a, b) => a.sortOrder - b.sortOrder),
  })).filter((entry) => entry.items.length > 0);

  const toggleGroup = (group) => setOpenGroups((current) => ({ ...current, [group]: !current[group] }));

  return (
    <div className="flex h-full flex-col">
      <div
        className={cn('flex h-16 shrink-0 items-center border-b border-line px-4', collapsed && 'justify-center px-2')}
      >
        <BrandLogo collapsed={collapsed} to={ROUTES.app} />
      </div>

      <nav aria-label={t('common.appName')} className="scrollbar-thin flex-1 overflow-y-auto px-3 py-4">
        {groups.map(({ group, items }) => {
          const groupLabel = t(GROUP_LABEL_KEYS[group]);
          const isOpen = openGroups[group] ?? true;
          return (
            <div key={group} className="mb-5">
              {!collapsed && (
                <button
                  type="button"
                  className="mb-2 flex w-full items-center justify-between rounded-lg px-3 py-1 text-left text-xs font-semibold uppercase tracking-wider text-content-muted/80 hover:bg-surface-muted hover:text-content"
                  onClick={() => toggleGroup(group)}
                  aria-expanded={isOpen}
                  aria-controls={`nav-group-${group}`}
                >
                  <span>{groupLabel}</span>
                  <ChevronDown className={cn('size-4 transition-transform', !isOpen && '-rotate-90')} aria-hidden />
                </button>
              )}
              <ul id={`nav-group-${group}`} className={cn('flex flex-col gap-1', !collapsed && !isOpen && 'hidden')}>
                {items.map((item) => {
                  const Icon = NAV_ICONS[item.screenKey];
                  const label = t(item.nameKey);
                  return (
                    <li key={item.screenKey}>
                      <NavLink
                        to={item.route}
                        onClick={onNavigate}
                        title={collapsed ? `${groupLabel}: ${label}` : undefined}
                        className={({ isActive }) =>
                          cn(
                            'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                            collapsed && 'justify-center px-0',
                            isActive
                              ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                              : 'text-content-muted hover:bg-surface-muted hover:text-content',
                          )
                        }
                      >
                        <Icon className="size-5 shrink-0" aria-hidden />
                        {collapsed ? (
                          <span className="sr-only">{label}</span>
                        ) : (
                          <span className="truncate">{label}</span>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>
    </div>
  );
};
