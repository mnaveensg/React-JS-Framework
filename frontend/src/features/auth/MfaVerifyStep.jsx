import { KeyRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Input, Skeleton } from '@/components/ui';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { cancelMfa, clearLoginError, verifyMfa } from '@/store/slices/authSlice';
import { useAuthError } from './useAuthError';
import { useGoogleButton } from './useGoogleButton';

/** Second sign-in step: prove it is you with the linked Google account, or with a recovery code. */
export const MfaVerifyStep = ({ mfa }) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const loginError = useAppSelector((state) => state.auth.loginError);
  const errorText = useAuthError(loginError);
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async (factor) => {
    setIsSubmitting(true);
    await dispatch(verifyMfa(factor));
    setIsSubmitting(false);
  };

  const buttonContainer = useRef(null);
  const googleState = useGoogleButton(
    buttonContainer,
    mfa.googleClientId,
    mfa.nonce,
    (credential) => void submit({ googleCredential: credential }),
  );

  const onRecoverySubmit = (event) => {
    event.preventDefault();
    if (recoveryCode.trim()) void submit({ recoveryCode: recoveryCode.trim() });
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-center text-sm text-content-muted">
        {mfa.enrolled ? t('auth.mfa.verifyIntro') : t('auth.mfa.enrolIntro')}
      </p>
      {errorText && <Alert variant="error">{errorText}</Alert>}

      {useRecovery ? (
        <form onSubmit={onRecoverySubmit} className="flex flex-col gap-4" noValidate>
          <Input
            label={t('auth.mfa.recoveryCode')}
            hint={t('auth.mfa.recoveryHint')}
            autoComplete="off"
            autoFocus
            spellCheck={false}
            leftIcon={<KeyRound className="size-4" />}
            value={recoveryCode}
            onChange={(event) => {
              setRecoveryCode(event.target.value);
              if (loginError) dispatch(clearLoginError());
            }}
          />
          <Button
            variant="submit"
            type="submit"
            size="lg"
            loading={isSubmitting}
            disabled={!recoveryCode.trim()}
            className="w-full"
          >
            {t('auth.mfa.verify')}
          </Button>
        </form>
      ) : (
        <div
          className="flex min-h-11 flex-col items-center justify-center gap-2"
          aria-busy={googleState === 'loading' || isSubmitting}
        >
          {googleState === 'loading' && <Skeleton className="h-10 w-80 max-w-full rounded-full" />}
          {googleState === 'error' && <Alert variant="error">{t('auth.mfa.googleUnavailable')}</Alert>}
          <div ref={buttonContainer} className={isSubmitting ? 'pointer-events-none opacity-60' : undefined} />
        </div>
      )}

      <div className="flex flex-col items-center gap-1 text-sm">
        {mfa.enrolled && (
          <button
            type="button"
            className="font-medium text-brand-600 hover:underline dark:text-brand-300"
            onClick={() => {
              setUseRecovery((current) => !current);
              dispatch(clearLoginError());
            }}
          >
            {useRecovery ? t('auth.mfa.useGoogle') : t('auth.mfa.useRecovery')}
          </button>
        )}
        <button
          type="button"
          className="text-content-muted hover:text-content hover:underline"
          onClick={() => dispatch(cancelMfa())}
        >
          {t('auth.mfa.back')}
        </button>
      </div>
    </div>
  );
};
