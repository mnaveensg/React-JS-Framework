import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, User } from 'lucide-react';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Alert, Button, Input, PasswordInput } from '@/components/ui';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { clearLoginError, login } from '@/store/slices/authSlice';
import { useAuthError } from './useAuthError';

/** First sign-in step: username and password. Navigation after success is the page's job. */
export const CredentialsStep = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { loginError, sessionEndReason } = useAppSelector((state) => state.auth);
  const errorText = useAuthError(loginError);

  const schema = useMemo(
    () =>
      z.object({
        username: z.string().trim().min(1, t('validation.required')),
        password: z.string().min(1, t('validation.required')),
      }),
    [t],
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } });

  const clearError = () => loginError && dispatch(clearLoginError());

  return (
    <form
      onSubmit={handleSubmit(async (values) => void (await dispatch(login(values))))}
      noValidate
      className="flex flex-col gap-4"
    >
      {sessionEndReason === 'expired' && !loginError && <Alert variant="warning">{t('auth.sessionExpired')}</Alert>}
      {sessionEndReason === 'signedOut' && !loginError && <Alert variant="info">{t('auth.signedOut')}</Alert>}
      {errorText && <Alert variant="error">{errorText}</Alert>}

      <Input
        label={t('auth.username')}
        autoComplete="username"
        autoFocus
        leftIcon={<User className="size-4" />}
        error={errors.username?.message}
        {...register('username', { onChange: clearError })}
      />
      <PasswordInput
        label={t('auth.password')}
        autoComplete="current-password"
        leftIcon={<Lock className="size-4" />}
        error={errors.password?.message}
        {...register('password', { onChange: clearError })}
      />

      <Button variant="submit" type="submit" size="lg" loading={isSubmitting} className="mt-2 w-full">
        {isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
      </Button>
    </form>
  );
};
