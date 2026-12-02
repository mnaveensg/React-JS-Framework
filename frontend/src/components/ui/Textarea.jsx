import { cn } from '@/lib/cn';
import { FieldShell } from './FieldShell';
import { CONTROL_BASE, controlBorder, useFieldIds } from './fieldUtils';

export const Textarea = ({ label, error, hint, wrapperClassName, className, id, required, rows = 3, ...props }) => {
  const { fieldId, describedBy, invalid } = useFieldIds(id, error, hint);

  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint} required={required} className={wrapperClassName}>
      <textarea
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn(CONTROL_BASE, controlBorder(invalid), 'resize-y px-3 py-2', className)}
        {...props}
      />
    </FieldShell>
  );
};
