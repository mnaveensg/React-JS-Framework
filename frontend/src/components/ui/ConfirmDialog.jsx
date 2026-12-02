import { AlertTriangle } from 'lucide-react';

import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Modal } from './Modal';

export const ConfirmDialog = ({ open, title, message, confirmLabel, loading = false, onConfirm, onCancel }) => {
  const { t } = useTranslation();

  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm" busy={loading}>
      <div className="flex gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400">
          <AlertTriangle className="size-5" aria-hidden />
        </span>
        <p className="pt-1 text-sm text-content-muted">{message}</p>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="cancel" onClick={onCancel} disabled={loading}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" onClick={onConfirm} loading={loading}>
          {confirmLabel ?? t('common.delete')}
        </Button>
      </div>
    </Modal>
  );
};
