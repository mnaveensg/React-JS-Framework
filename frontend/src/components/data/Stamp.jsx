import { formatDateTime } from '@/lib/format';

/** Name over timestamp, used for "created by/at" and "updated by/at" cells. */
export const Stamp = ({ by, at, locale }) =>
  by ? (
    <div className="min-w-0">
      <p className="truncate text-sm font-medium text-content">{by}</p>
      <p className="truncate text-xs text-content-muted">{formatDateTime(at, locale)}</p>
    </div>
  ) : (
    <span className="text-content-muted">—</span>
  );
