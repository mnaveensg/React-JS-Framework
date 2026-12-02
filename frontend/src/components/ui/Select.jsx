import { ChevronDown } from 'lucide-react';

import { cn } from '@/lib/cn';
import { FieldShell } from './FieldShell';
import { CONTROL_BASE, controlBorder, useFieldIds } from './fieldUtils';

export const Select = ({
  label,
  error,
  hint,
  options,
  placeholder,
  wrapperClassName,
  className,
  id,
  required,
  ...props
}) => {
  const { fieldId, describedBy, invalid } = useFieldIds(id, error, hint);

  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint} required={required} className={wrapperClassName}>
      <div className="relative">
        <select
          id={fieldId}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(CONTROL_BASE, controlBorder(invalid), 'h-10 appearance-none pl-3 pr-9', className)}
          {...props}
        >
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-content-muted"
          aria-hidden
        />
      </div>
    </FieldShell>
  );
};
