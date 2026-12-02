import { cn } from '@/lib/cn';

/** Round icon button used in the header (language, theme, notifications, user). */
export const TriggerButton = ({ label, expanded, className, children, ...props }) => (
  <button
    type="button"
    aria-label={label}
    aria-haspopup="true"
    aria-expanded={expanded}
    title={label}
    className={cn(
      'relative flex size-10 items-center justify-center rounded-xl text-content-muted transition-colors hover:bg-surface-muted hover:text-content',
      className,
    )}
    {...props}
  >
    {children}
  </button>
);

/** Full-width row inside a popover menu. */
export const MenuButton = ({ className, ...props }) => (
  <button
    type="button"
    className={cn(
      'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-content transition-colors hover:bg-surface-muted',
      className,
    )}
    {...props}
  />
);
