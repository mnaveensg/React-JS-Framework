import { Search, X } from 'lucide-react';

import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

export const SearchInput = ({ value, onValueChange, className, ...props }) => {
  const { t } = useTranslation();

  return (
    <div className={cn('relative w-full sm:max-w-xs', className)}>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-content-muted"
        aria-hidden
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        aria-label={props.placeholder ?? t('common.search')}
        className="h-10 w-full rounded-xl border border-line bg-surface pl-10 pr-9 text-sm text-content placeholder:text-content-muted/70 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 [&::-webkit-search-cancel-button]:hidden"
        {...props}
      />
      {value && (
        <button
          type="button"
          onClick={() => onValueChange('')}
          aria-label={t('common.close')}
          className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-content-muted hover:bg-surface-muted hover:text-content"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
};
