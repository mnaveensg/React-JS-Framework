import { cn } from '@/lib/cn';

/** Label, hint and error wrapper shared by every form control, so spacing and a11y wiring live in one place. */
export const FieldShell = ({ id, label, error, hint, required, className, children }) => (
  <div className={cn('flex flex-col gap-1.5', className)}>
    {label && (
      <label htmlFor={id} className="text-sm font-medium text-content">
        {label}
        {required && (
          <span className="ml-0.5 text-red-500" aria-hidden>
            *
          </span>
        )}
      </label>
    )}
    {children}
    {error ? (
      <p id={`${id}-error`} role="alert" className="text-xs text-red-600 dark:text-red-400">
        {error}
      </p>
    ) : (
      hint && (
        <p id={`${id}-hint`} className="text-xs text-content-muted">
          {hint}
        </p>
      )
    )}
  </div>
);
