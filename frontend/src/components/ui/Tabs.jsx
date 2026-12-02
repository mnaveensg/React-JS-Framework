import { useRef } from 'react';
import { cn } from '@/lib/cn';

/** Tab strip with arrow, Home and End keyboard navigation. Panels are rendered by the caller. */
export const Tabs = ({ tabs, value, onChange, ariaLabel, variant = 'pill', fullWidth = false, className }) => {
  const listRef = useRef(null);
  const underline = variant === 'underline';

  const onKeyDown = (event) => {
    const enabled = tabs.filter((tab) => !tab.disabled);
    const index = enabled.findIndex((tab) => tab.id === value);
    const lastIndex = enabled.length - 1;
    const target =
      event.key === 'ArrowRight'
        ? enabled[index === lastIndex ? 0 : index + 1]
        : event.key === 'ArrowLeft'
          ? enabled[index <= 0 ? lastIndex : index - 1]
          : event.key === 'Home'
            ? enabled[0]
            : event.key === 'End'
              ? enabled[lastIndex]
              : undefined;
    if (!target) return;
    event.preventDefault();
    onChange(target.id);
    listRef.current?.querySelector(`[data-tab="${target.id}"]`)?.focus();
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={cn(
        'scrollbar-thin flex gap-1 overflow-x-auto',
        underline ? 'border-b border-line' : 'rounded-2xl border border-line bg-surface-muted p-1',
        className,
      )}
    >
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-tab={tab.id}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => onChange(tab.id)}
            className={cn(
              'inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
              fullWidth && 'flex-1',
              underline
                ? cn(
                    '-mb-px border-b-2 px-4 py-2.5',
                    selected
                      ? 'border-brand-600 text-brand-700 dark:text-brand-300'
                      : 'border-transparent text-content-muted hover:text-content',
                  )
                : cn(
                    'rounded-xl px-4 py-2',
                    selected
                      ? 'bg-surface text-brand-700 shadow-sm dark:text-brand-300'
                      : 'text-content-muted hover:text-content',
                  ),
            )}
          >
            {tab.icon}
            {tab.label}
            {tab.count !== undefined && (
              <span className="rounded-full bg-brand-500/10 px-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
