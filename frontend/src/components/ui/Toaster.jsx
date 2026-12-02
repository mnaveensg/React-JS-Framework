import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { TOAST_DURATION_MS } from '@/config/constants';
import { cn } from '@/lib/cn';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { dismissToast } from '@/store/slices/uiSlice';

const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info, warning: TriangleAlert };
const COLORS = {
  success: 'text-emerald-500',
  error: 'text-red-500',
  info: 'text-sky-500',
  warning: 'text-amber-500',
};

const ToastItem = ({ toast }) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const Icon = ICONS[toast.type];

  useEffect(() => {
    const timer = setTimeout(() => dispatch(dismissToast(toast.id)), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id]);

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      className="flex animate-slide-up items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-2xl"
    >
      <Icon className={cn('mt-0.5 size-5 shrink-0', COLORS[toast.type])} aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-content">{toast.message}</p>
      <button
        type="button"
        onClick={() => dispatch(dismissToast(toast.id))}
        aria-label={t('common.close')}
        className="flex size-6 shrink-0 items-center justify-center rounded-md text-content-muted hover:bg-surface-muted"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
};

export const Toaster = () => {
  const toasts = useAppSelector((state) => state.ui.toasts);
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[60] flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96">
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <ToastItem toast={toast} />
        </div>
      ))}
    </div>
  );
};
