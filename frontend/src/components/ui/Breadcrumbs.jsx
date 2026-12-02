import { ChevronRight } from 'lucide-react';

import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';

/** Location trail; the last item is the current page. */
export const Breadcrumbs = ({ items, ariaLabel, className }) => (
  <nav aria-label={ariaLabel} className={className}>
    <ol className="flex flex-wrap items-center gap-1.5 text-sm text-content-muted">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <li key={index} className="flex items-center gap-1.5">
            {item.to && !isLast ? (
              <Link to={item.to} className="rounded transition-colors hover:text-content">
                {item.label}
              </Link>
            ) : (
              <span className={cn(isLast && 'font-medium text-content')} aria-current={isLast ? 'page' : undefined}>
                {item.label}
              </span>
            )}
            {!isLast && <ChevronRight className="size-3.5" aria-hidden />}
          </li>
        );
      })}
    </ol>
  </nav>
);
