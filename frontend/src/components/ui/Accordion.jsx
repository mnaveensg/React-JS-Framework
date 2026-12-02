import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/cn';

/** Stacked, collapsible sections (settings, FAQs, grouped details). */
export const Accordion = ({ items, type = 'single', defaultOpen = [], value, onValueChange, className }) => {
  const baseId = useId();
  const [internal, setInternal] = useState([...defaultOpen]);
  const open = value ?? internal;

  const toggle = (id) => {
    const isOpen = open.includes(id);
    const next = type === 'single' ? (isOpen ? [] : [id]) : isOpen ? open.filter((item) => item !== id) : [...open, id];
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };

  return (
    <div className={cn('divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface', className)}>
      {items.map((item) => {
        const isOpen = open.includes(item.id);
        const panelId = `${baseId}-${item.id}-panel`;
        return (
          <div key={item.id}>
            <h3>
              <button
                type="button"
                id={`${baseId}-${item.id}`}
                aria-expanded={isOpen}
                aria-controls={panelId}
                disabled={item.disabled}
                onClick={() => toggle(item.id)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-semibold text-content transition-colors hover:bg-surface-muted disabled:opacity-50"
              >
                {item.icon && <span className="text-content-muted">{item.icon}</span>}
                <span className="min-w-0 flex-1">{item.title}</span>
                <ChevronDown
                  className={cn('size-4 shrink-0 text-content-muted transition-transform', isOpen && 'rotate-180')}
                  aria-hidden
                />
              </button>
            </h3>
            {/* grid-rows animates height without measuring; inert keeps collapsed content out of the tab order */}
            <div
              id={panelId}
              role="region"
              aria-labelledby={`${baseId}-${item.id}`}
              inert={!isOpen}
              className={cn(
                'grid transition-[grid-template-rows] duration-200',
                isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
              )}
            >
              <div className="overflow-hidden">
                <div className="px-4 pb-4 text-sm text-content-muted">{item.content}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
