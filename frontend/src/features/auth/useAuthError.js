import { useTranslation } from 'react-i18next';

/** Translated text for a sign-in failure, or null when there is none. */
export const useAuthError = (failure) => {
  const { t, i18n } = useTranslation();
  if (!failure) return null;
  const key = `errors.${failure.code}`;
  return i18n.exists(key) ? t(key) : t('errors.generic');
};
