import { cloneElement, useId } from 'react';
import { cn } from '@/lib/cn';

const SIDES = {
  top: 'bottom-full left-1/2 mb-2 -translate-x-1/2',
  bottom: 'left-1/2 top-full mt-2 -translate-x-1/2',
  left: 'right-full top-1/2 mr-2 -translate-y-1/2',
  right: 'left-full top-1/2 ml-2 -translate-y-1/2',
};

/** CSS-only tip shown on hover and keyboard focus. Not for essential information: touch users never see it. */
export const Tooltip = ({ content, side = 'top', children }) => {
  const id = useId();
  return (
    <span className="group/tip relative inline-flex">
      {cloneElement(children, { 'aria-describedby': id })}
      <span
        id={id}
        role="tooltip"
        className={cn(
          'pointer-events-none absolute z-50 w-max max-w-64 rounded-lg bg-content px-2.5 py-1.5 text-xs font-medium text-surface opacity-0 shadow-lg transition-opacity duration-150',
          'group-focus-within/tip:opacity-100 group-hover/tip:opacity-100',
          SIDES[side],
        )}
      >
        {content}
      </span>
    </span>
  );
};
