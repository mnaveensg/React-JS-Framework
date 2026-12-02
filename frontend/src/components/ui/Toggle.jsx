import { Check } from 'lucide-react';
import { useId } from 'react';
import { cn } from '@/lib/cn';

/** Native checkbox, styled. Works with `register()` and keeps keyboard and screen-reader behaviour for free. */
export const Checkbox = ({ label, hint, className, id, ...props }) => {
  const generated = useId();
  const fieldId = id ?? generated;

  return (
    <label
      htmlFor={fieldId}
      className={cn(
        'inline-flex cursor-pointer items-start gap-2.5',
        props.disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      <span className="relative mt-0.5 flex size-5 shrink-0 items-center justify-center">
        <input
          id={fieldId}
          type="checkbox"
          className="peer absolute inset-0 size-full cursor-[inherit] appearance-none rounded-md border border-line bg-surface checked:border-brand-600 checked:bg-brand-600"
          {...props}
        />
        <Check
          className="pointer-events-none relative size-3.5 text-white opacity-0 peer-checked:opacity-100"
          strokeWidth={3}
          aria-hidden
        />
      </span>
      {(label || hint) && (
        <span className="flex flex-col">
          {label && <span className="text-sm font-medium text-content">{label}</span>}
          {hint && <span className="text-xs text-content-muted">{hint}</span>}
        </span>
      )}
    </label>
  );
};

/** On/off switch (role="switch") built on a checkbox so it also works with `register()`. */
export const Switch = ({ label, hint, className, id, ...props }) => {
  const generated = useId();
  const fieldId = id ?? generated;

  return (
    <label
      htmlFor={fieldId}
      className={cn(
        'inline-flex cursor-pointer items-start gap-3',
        props.disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      <span className="relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center">
        <input id={fieldId} type="checkbox" role="switch" className="peer sr-only" {...props} />
        <span className="absolute inset-0 rounded-full bg-line transition-colors peer-checked:bg-brand-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500" />
        <span className="absolute left-0.5 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </span>
      {(label || hint) && (
        <span className="flex flex-col">
          {label && <span className="text-sm font-medium text-content">{label}</span>}
          {hint && <span className="text-xs text-content-muted">{hint}</span>}
        </span>
      )}
    </label>
  );
};
