import { Check } from 'lucide-react';

import { cn } from '@/lib/cn';
import { Popover } from './Popover';

const focusSibling = (event) => {
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
  if (step === 0) return;
  event.preventDefault();
  const buttons = [...event.currentTarget.querySelectorAll('button:not(:disabled)')];
  const index = buttons.indexOf(document.activeElement);
  buttons[(index + step + buttons.length) % buttons.length]?.focus();
};

/** Action list opened from a trigger button; Esc and outside click close it, arrow keys move between rows. */
export const DropdownMenu = ({ renderTrigger, items, align = 'right', panelClassName }) => (
  <Popover renderTrigger={renderTrigger} align={align} panelClassName={cn('min-w-48 p-1.5', panelClassName)}>
    {(close) => (
      <div role="menu" onKeyDown={focusSibling}>
        {items.map((item) => {
          const isCheckbox = item.checked !== undefined;
          return (
            <button
              key={item.id}
              type="button"
              role={isCheckbox ? 'menuitemcheckbox' : 'menuitem'}
              aria-checked={isCheckbox ? item.checked : undefined}
              disabled={item.disabled}
              onClick={() => {
                item.onSelect();
                if (!isCheckbox) close();
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-surface-muted disabled:pointer-events-none disabled:opacity-50',
                item.danger
                  ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10'
                  : 'text-content',
              )}
            >
              {item.icon}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.checked && <Check className="size-4 text-brand-600" aria-hidden />}
            </button>
          );
        })}
      </div>
    )}
  </Popover>
);
