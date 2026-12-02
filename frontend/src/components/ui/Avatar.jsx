import { cn } from '@/lib/cn';
import { getInitials } from '@/lib/format';

export const Avatar = ({ name, className }) => (
  <span
    aria-hidden
    className={cn(
      'inline-flex size-9 shrink-0 select-none items-center justify-center rounded-full bg-linear-to-br from-brand-500 to-violet-500 text-xs font-semibold text-white',
      className,
    )}
  >
    {getInitials(name)}
  </span>
);
