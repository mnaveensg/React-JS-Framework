import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Popover } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setTheme } from '@/store/slices/uiSlice';
import { MenuButton, TriggerButton } from './MenuParts';

const OPTIONS = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
];

export const ThemeToggle = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.ui.theme);
  const CurrentIcon = OPTIONS.find((option) => option.value === theme)?.icon ?? Monitor;

  return (
    <Popover
      renderTrigger={({ open, toggle }) => (
        <TriggerButton label={t('theme.toggle')} onClick={toggle} expanded={open}>
          <CurrentIcon className="size-5" />
        </TriggerButton>
      )}
      panelClassName="w-44 p-1.5"
    >
      {(close) =>
        OPTIONS.map(({ value, icon: Icon }) => (
          <MenuButton
            key={value}
            onClick={() => {
              dispatch(setTheme(value));
              close();
            }}
            className={cn(theme === value && 'font-semibold text-brand-600 dark:text-brand-300')}
          >
            <Icon className="size-4" />
            {t(`theme.${value}`)}
            {theme === value && <Check className="ml-auto size-4" />}
          </MenuButton>
        ))
      }
    </Popover>
  );
};
