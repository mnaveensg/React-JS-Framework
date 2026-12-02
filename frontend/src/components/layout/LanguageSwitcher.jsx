import { Check, Languages } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Popover } from '@/components/ui';
import { LANGUAGES } from '@/config/constants';
import { cn } from '@/lib/cn';
import { MenuButton, TriggerButton } from './MenuParts';

export const LanguageSwitcher = () => {
  const { t, i18n } = useTranslation();
  const current = i18n.resolvedLanguage ?? 'en';

  return (
    <Popover
      renderTrigger={({ open, toggle }) => (
        <TriggerButton label={t('language.label')} onClick={toggle} expanded={open}>
          <Languages className="size-5" />
        </TriggerButton>
      )}
      panelClassName="w-44 p-1.5"
    >
      {(close) =>
        LANGUAGES.map((language) => (
          <MenuButton
            key={language.code}
            onClick={() => {
              void i18n.changeLanguage(language.code);
              close();
            }}
            className={cn(current === language.code && 'font-semibold text-brand-600 dark:text-brand-300')}
          >
            {language.label}
            {current === language.code && <Check className="ml-auto size-4" />}
          </MenuButton>
        ))
      }
    </Popover>
  );
};
