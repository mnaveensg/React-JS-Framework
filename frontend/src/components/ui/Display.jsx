import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';

import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from './Button';

export const Card = ({ className, ...props }) => (
  <div className={cn('rounded-2xl border border-line bg-surface shadow-card', className)} {...props} />
);

export const Spinner = ({ className }) => (
  <Loader2 className={cn('size-5 animate-spin text-brand-500', className)} aria-hidden />
);

export const Skeleton = ({ className }) => (
  <div className={cn('animate-pulse rounded-lg bg-surface-muted', className)} aria-hidden />
);

export const EmptyState = ({ icon, title, description, action, className }) => (
  <div className={cn('flex flex-col items-center justify-center gap-3 px-6 py-12 text-center', className)}>
    {icon && (
      <div className="flex size-14 items-center justify-center rounded-2xl bg-surface-muted text-content-muted">
        {icon}
      </div>
    )}
    <div>
      <p className="text-base font-semibold text-content">{title}</p>
      {description && <p className="mt-1 text-sm text-content-muted">{description}</p>}
    </div>
    {action}
  </div>
);

export const PageHeader = ({ title, description, actions }) => (
  <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      <h1 className="text-2xl font-bold tracking-tight text-content sm:text-3xl">{title}</h1>
      {description && <p className="mt-1 text-sm text-content-muted sm:text-base">{description}</p>}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/** Standard "could not load" panel with a retry button. */
export const ErrorState = ({ title, description, onRetry, className }) => {
  const { t } = useTranslation();
  return (
    <EmptyState
      className={className}
      icon={<AlertTriangle className="size-7" />}
      title={title ?? t('states.errorTitle')}
      description={description}
      action={
        onRetry && (
          <Button variant="outline" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        )
      }
    />
  );
};

/** One place that decides between loading, error, empty and content, so every screen behaves the same. */
export const QueryBoundary = ({
  isLoading,
  isError,
  isEmpty = false,
  onRetry,
  loading,
  emptyTitle,
  emptyDescription,
  children,
}) => {
  const { t } = useTranslation();
  if (isLoading) {
    return (
      <>
        {loading ?? (
          <div className="flex min-h-40 items-center justify-center">
            <Spinner className="size-7" />
          </div>
        )}
      </>
    );
  }
  if (isError) return <ErrorState onRetry={onRetry} />;
  if (isEmpty) {
    return (
      <EmptyState
        icon={<Inbox className="size-7" />}
        title={emptyTitle ?? t('states.emptyTitle')}
        description={emptyDescription}
      />
    );
  }
  return <>{children}</>;
};
