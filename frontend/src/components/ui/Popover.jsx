import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

/** Click-outside / Esc dismissable floating panel used by the notification bell and user menu. */
export const Popover = ({ renderTrigger, children, align = 'right', panelClassName, onOpenChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const update = useCallback(
    (next) => {
      setOpen(next);
      onOpenChange?.(next);
    },
    [onOpenChange],
  );
  const close = useCallback(() => update(false), [update]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) close();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, close]);

  return (
    <div ref={containerRef} className="relative">
      {renderTrigger({ open, toggle: () => update(!open) })}
      {open && (
        <div
          className={cn(
            'absolute top-full z-40 mt-2 animate-slide-up rounded-2xl border border-line bg-surface shadow-2xl',
            align === 'right' ? 'right-0' : 'left-0',
            panelClassName,
          )}
        >
          {typeof children === 'function' ? children(close) : children}
        </div>
      )}
    </div>
  );
};
