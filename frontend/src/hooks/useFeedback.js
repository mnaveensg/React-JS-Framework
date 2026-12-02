import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { toApiError } from '@/lib/errors';
import { pushToast } from '@/store/slices/uiSlice';
import { useAppDispatch } from '@/store/hooks';

/** Turns any thrown value into a translated, user-facing message (falls back to the server text, then a generic one). */
export const useErrorMessage = () => {
  const { t, i18n } = useTranslation();

  return useCallback(
    (error) => {
      const apiError = toApiError(error);
      const key = `errors.${apiError.code}`;
      const base = i18n.exists(key)
        ? t(key)
        : apiError.status >= 400 && apiError.status < 500 && apiError.message
          ? apiError.message
          : t('errors.generic');
      return apiError.requestId && apiError.status >= 500
        ? `${base} (${t('errors.requestId', { id: apiError.requestId.slice(0, 8) })})`
        : base;
    },
    [t, i18n],
  );
};

export const useToast = () => {
  const dispatch = useAppDispatch();
  return useCallback((type, message) => void dispatch(pushToast(type, message)), [dispatch]);
};
