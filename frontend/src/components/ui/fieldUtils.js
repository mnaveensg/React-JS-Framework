import { useId } from 'react';

/** Describes the control to assistive tech: points at the error when present, otherwise the hint. */
export const useFieldIds = (id, error, hint) => {
  const generated = useId();
  const fieldId = id ?? generated;
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined;
  return { fieldId, describedBy, invalid: Boolean(error) };
};

export const CONTROL_BASE =
  'w-full rounded-xl border bg-surface text-sm text-content placeholder:text-content-muted/70 transition-colors ' +
  'focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-70';

export const controlBorder = (invalid) => (invalid ? 'border-red-500' : 'border-line');
