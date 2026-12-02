import { CornerDownLeft, Languages, LogOut, Monitor, Moon, Search, Sun } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { LANGUAGES } from '@/config/constants';
import { useSignOut } from '@/features/auth/useSignOut';
import { useOverlay } from '@/hooks/useOverlay';
import { cn } from '@/lib/cn';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setTheme } from '@/store/slices/uiSlice';
import { NAV_ICONS } from './navIcons';

const THEMES = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
];

const PaletteDialog = ({ onClose }) => {
  const { t, i18n } = useTranslation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const menu = useAppSelector((state) => state.auth.profile?.menu);
  const listId = useId();
  const panelRef = useRef(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  useOverlay(true, onClose, panelRef);

  const commands = useMemo(
    () => [
      ...[...(menu ?? [])]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((item) => ({
          id: `go-${item.screenKey}`,
          label: t(item.nameKey),
          group: t('commandPalette.goTo'),
          icon: NAV_ICONS[item.screenKey],
          run: () => navigate(item.route),
        })),
      ...THEMES.map(({ value, icon }) => ({
        id: `theme-${value}`,
        label: t(`theme.${value}`),
        group: t('commandPalette.theme'),
        icon,
        run: () => dispatch(setTheme(value)),
      })),
      ...LANGUAGES.map((language) => ({
        id: `lang-${language.code}`,
        label: language.label,
        group: t('commandPalette.language'),
        icon: Languages,
        run: () => void i18n.changeLanguage(language.code),
      })),
      {
        id: 'sign-out',
        label: t('common.signOut'),
        group: t('commandPalette.account'),
        icon: LogOut,
        run: () => void signOut(),
      },
    ],
    [menu, t, i18n, dispatch, navigate, signOut],
  );

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle
      ? commands.filter((command) => `${command.label} ${command.group}`.toLowerCase().includes(needle))
      : commands;
  }, [commands, query]);

  const choose = (command) => {
    if (!command) return;
    onClose();
    command.run();
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (results.length === 0 ? 0 : (current + step + results.length) % results.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(results[active]);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <div className="absolute inset-0 animate-fade-in bg-black/50 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('commandPalette.title')}
        tabIndex={-1}
        className="relative w-full max-w-xl animate-slide-up overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl outline-none"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-5 text-content-muted" aria-hidden />
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={results[active] ? `${listId}-${results[active].id}` : undefined}
            aria-label={t('commandPalette.title')}
            placeholder={t('commandPalette.placeholder')}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            className="h-14 flex-1 bg-transparent text-base text-content outline-none placeholder:text-content-muted"
          />
          <kbd className="rounded-md border border-line px-1.5 py-0.5 text-xs text-content-muted">Esc</kbd>
        </div>

        <ul id={listId} role="listbox" className="scrollbar-thin max-h-80 overflow-y-auto p-2">
          {results.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-content-muted">{t('commandPalette.empty')}</li>
          )}
          {results.map((command, index) => {
            const Icon = command.icon;
            const showGroup = index === 0 || results[index - 1]?.group !== command.group;
            return (
              <li key={command.id} role="presentation">
                {showGroup && (
                  <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-content-muted/80">
                    {command.group}
                  </p>
                )}
                <div
                  id={`${listId}-${command.id}`}
                  role="option"
                  aria-selected={index === active}
                  onMouseMove={() => setActive(index)}
                  onClick={() => choose(command)}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-content',
                    index === active && 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200',
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{command.label}</span>
                  {index === active && <CornerDownLeft className="size-4 opacity-60" aria-hidden />}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

/** Ctrl/Cmd+K launcher for navigation and common actions. Mounted once in the app layout. */
export const CommandPalette = ({ open, onClose }) => (open ? <PaletteDialog onClose={onClose} /> : null);
