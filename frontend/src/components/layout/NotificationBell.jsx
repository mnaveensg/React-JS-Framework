import { AlertCircle, Bell, CheckCheck, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Popover, Spinner } from '@/components/ui';
import { NOTIFICATION_POLL_MS } from '@/config/constants';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/store/slices/notificationSlice';

import { TriggerButton } from './MenuParts';

const ICONS = { info: Info, success: CheckCircle2, warning: TriangleAlert, error: AlertCircle };
const TONES = {
  info: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300',
  success: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  warning: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  error: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300',
};
const SCROLL_LOAD_THRESHOLD_PX = 80;
const MAX_BADGE = 99;

const NotificationRow = ({ notification, onRead }) => {
  const { t, i18n } = useTranslation();
  const Icon = ICONS[notification.type];

  return (
    <button
      type="button"
      onClick={() => !notification.isRead && onRead(notification.id)}
      className={cn(
        'flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-surface-muted',
        !notification.isRead && 'bg-brand-50/50 dark:bg-brand-500/5',
      )}
    >
      <span
        className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg', TONES[notification.type])}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-content">{t(notification.titleKey)}</span>
        <span className="block text-sm text-content-muted">
          {t(notification.messageKey, notification.params ?? {})}
        </span>
        <span className="mt-0.5 block text-xs text-content-muted/80">
          {formatDateTime(notification.createdAt, i18n.language)}
        </span>
      </span>
      {!notification.isRead && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-500" aria-hidden />}
    </button>
  );
};

/** Header bell: unread badge (polled), popup list with infinite scroll, mark as read. */
export const NotificationBell = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { items, unreadCount, status, nextCursor } = useAppSelector((state) => state.notifications);

  useEffect(() => {
    void dispatch(fetchUnreadCount());
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void dispatch(fetchUnreadCount());
    }, NOTIFICATION_POLL_MS);
    return () => clearInterval(timer);
  }, [dispatch]);

  const onScroll = (event) => {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < SCROLL_LOAD_THRESHOLD_PX && nextCursor && status === 'idle') {
      void dispatch(fetchNotifications({ more: true }));
    }
  };

  return (
    <Popover
      onOpenChange={(open) => {
        if (open) {
          void dispatch(fetchNotifications({ more: false }));
          void dispatch(fetchUnreadCount());
        }
      }}
      renderTrigger={({ open, toggle }) => (
        <TriggerButton
          label={unreadCount > 0 ? t('notifications.unread', { count: unreadCount }) : t('notifications.open')}
          onClick={toggle}
          expanded={open}
        >
          <Bell className="size-5" />
          {unreadCount > 0 && (
            <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-4 text-white">
              {unreadCount > MAX_BADGE ? `${MAX_BADGE}+` : unreadCount}
            </span>
          )}
        </TriggerButton>
      )}
      panelClassName="max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:mt-0 sm:w-96"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">{t('notifications.title')}</h2>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void dispatch(markAllNotificationsRead())}
            className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline dark:text-brand-300"
          >
            <CheckCheck className="size-3.5" aria-hidden />
            {t('notifications.markAllRead')}
          </button>
        )}
      </div>

      <div onScroll={onScroll} className="scrollbar-thin max-h-[min(24rem,60dvh)] overflow-y-auto">
        {status === 'loading' && items.length === 0 ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : status === 'failed' && items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-content-muted">{t('notifications.loadError')}</p>
        ) : items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-content-muted">{t('notifications.empty')}</p>
        ) : (
          items.map((notification) => (
            <NotificationRow
              key={notification.id}
              notification={notification}
              onRead={(id) => void dispatch(markNotificationRead(id))}
            />
          ))
        )}
        {status === 'loadingMore' && (
          <div className="flex justify-center py-3">
            <Spinner className="size-4" />
          </div>
        )}
      </div>
    </Popover>
  );
};
