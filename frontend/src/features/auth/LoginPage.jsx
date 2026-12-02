import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router-dom';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { Card, Stepper } from '@/components/ui';
import { ROUTES } from '@/config/constants';
import { useAppSelector } from '@/store/hooks';
import { CredentialsStep } from './CredentialsStep';
import { MfaVerifyStep } from './MfaVerifyStep';
import { RecoveryCodesStep } from './RecoveryCodesStep';

// Only in-app paths are honoured, so a crafted ?from= link cannot redirect users to another site after sign-in.
const safeRedirect = (value) => (typeof value === 'string' && value.startsWith('/app') ? value : ROUTES.app);

export const LoginPage = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const { status, mfa, pendingEnrolment } = useAppSelector((state) => state.auth);
  const redirectTo = safeRedirect(location.state?.from);

  if (status === 'authenticated') return <Navigate to={redirectTo} replace />;

  // 0 = password, 1 = Google or recovery code, 2 = recovery codes (first-time enrolment only).
  const step = pendingEnrolment ? 2 : mfa ? 1 : 0;
  const steps = [
    { id: 'password', label: t('auth.mfa.stepPassword') },
    { id: 'verify', label: mfa?.enrolled === false ? t('auth.mfa.stepLink') : t('auth.mfa.stepVerify') },
    ...(mfa?.enrolled === false ? [{ id: 'codes', label: t('auth.mfa.stepCodes') }] : []),
  ];
  const title = step === 0 ? t('auth.loginTitle') : step === 1 ? t('auth.mfa.title') : t('auth.mfa.codesTitle');

  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-20 top-10 size-96 rounded-full bg-brand-400/30 blur-3xl dark:bg-brand-500/20" />
        <div className="absolute -right-20 bottom-10 size-96 rounded-full bg-violet-400/30 blur-3xl dark:bg-violet-500/20" />
      </div>
      <PublicHeader showAuthButton={false} />

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md animate-slide-up p-6 sm:p-8">
          <div className="mb-6 flex flex-col items-center text-center">
            <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-brand-500 to-violet-600 text-white shadow-lg">
              <ShieldCheck className="size-7" aria-hidden />
            </span>
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            {step === 0 && <p className="mt-1 text-sm text-content-muted">{t('auth.loginSubtitle')}</p>}
          </div>

          {mfa && <Stepper steps={steps} current={step} ariaLabel={t('auth.mfa.progress')} className="mb-6" />}

          {pendingEnrolment ? (
            <RecoveryCodesStep codes={pendingEnrolment.recoveryCodes} />
          ) : mfa ? (
            <MfaVerifyStep mfa={mfa} />
          ) : (
            <CredentialsStep />
          )}

          {step === 0 && <p className="mt-6 text-center text-xs text-content-muted">{t('auth.secureNote')}</p>}
        </Card>
      </main>
    </div>
  );
};

export default LoginPage;
