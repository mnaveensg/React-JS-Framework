import { Loader2 } from 'lucide-react';

import { cn } from '@/lib/cn';

const VARIANTS = {
  primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800 focus-visible:outline-brand-500',
  secondary: 'bg-surface-muted text-content hover:bg-line border border-line',
  outline: 'border border-line bg-surface text-content hover:bg-surface-muted',
  ghost: 'text-content-muted hover:bg-surface-muted hover:text-content',
  danger: 'bg-red-600 text-white shadow-sm hover:bg-red-700 active:bg-red-800 focus-visible:outline-red-500',
  add: 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700 active:bg-emerald-800 focus-visible:outline-emerald-500',
  cancel: 'border border-line bg-surface text-content-muted hover:bg-surface-muted hover:text-content active:bg-line',
  submit:
    'bg-violet-600 text-white shadow-sm hover:bg-violet-700 active:bg-violet-800 focus-visible:outline-violet-500',
  save: 'bg-orange-600 text-white shadow-sm hover:bg-orange-700 active:bg-brand-800 focus-visible:outline-orange-500',
};

const SIZES = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-12 gap-2 rounded-xl px-6 text-base',
  icon: 'size-10 rounded-xl',
  iconSm: 'size-8 rounded-lg',
};

export const Button = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={cn(
      'inline-flex shrink-0 items-center justify-center font-medium transition-colors disabled:pointer-events-none disabled:opacity-50',
      VARIANTS[variant],
      SIZES[size],
      className,
    )}
    {...props}
  >
    {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : leftIcon}
    {children}
  </button>
);
