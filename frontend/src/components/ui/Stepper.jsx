import { Check } from 'lucide-react';

import { cn } from '@/lib/cn';

const StepMarker = ({ state, index }) => (
  <span
    className={cn(
      'flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors',
      state === 'done' && 'border-brand-600 bg-brand-600 text-white',
      state === 'current' && 'border-brand-600 bg-surface text-brand-700 ring-4 ring-brand-500/15 dark:text-brand-300',
      state === 'upcoming' && 'border-line bg-surface text-content-muted',
    )}
  >
    {state === 'done' ? <Check className="size-4" aria-hidden /> : index + 1}
  </span>
);

const StepText = ({ step, state, className }) => (
  <span className={cn('min-w-0 text-left', className)}>
    <span className={cn('block text-sm font-medium', state === 'upcoming' ? 'text-content-muted' : 'text-content')}>
      {step.label}
    </span>
    {step.description && <span className="block text-xs text-content-muted">{step.description}</span>}
  </span>
);

/** Progress through a multi-step flow (sign-in with MFA, wizards). Presentational: the caller owns the current step. */
export const Stepper = ({ steps, current, orientation = 'horizontal', onStepClick, ariaLabel, className }) => {
  const vertical = orientation === 'vertical';

  return (
    <ol aria-label={ariaLabel} className={cn('flex', vertical ? 'flex-col' : 'items-center', className)}>
      {steps.map((step, index) => {
        const state = index < current ? 'done' : index === current ? 'current' : 'upcoming';
        const isLast = index === steps.length - 1;
        const connector = cn('rounded', state === 'done' ? 'bg-brand-600' : 'bg-line');
        // On phones only the active label is shown so a horizontal stepper never overflows.
        const text = (
          <StepText
            step={step}
            state={state}
            className={!vertical && state !== 'current' ? 'max-sm:hidden' : undefined}
          />
        );
        const content = (
          <span className={cn('flex gap-3', vertical ? 'items-start' : 'items-center')}>
            <StepMarker state={state} index={index} />
            {text}
          </span>
        );

        return (
          <li
            key={step.id}
            aria-current={state === 'current' ? 'step' : undefined}
            className={cn(vertical ? 'flex flex-col' : 'flex items-center', !vertical && !isLast && 'flex-1')}
          >
            {onStepClick && state === 'done' ? (
              <button type="button" onClick={() => onStepClick(index)} className="rounded-lg">
                {content}
              </button>
            ) : (
              content
            )}
            {!isLast && (
              <span
                className={cn(connector, vertical ? 'ml-[0.9375rem] my-1 h-6 w-0.5' : 'mx-3 h-0.5 flex-1')}
                aria-hidden
              />
            )}
          </li>
        );
      })}
    </ol>
  );
};
