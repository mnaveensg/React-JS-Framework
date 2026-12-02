import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Button, Checkbox, CopyButton } from '@/components/ui';
import { useAppDispatch } from '@/store/hooks';
import { finishEnrolment } from '@/store/slices/authSlice';

/** Last enrolment step. The codes exist only in this response, so the user must confirm they stored them. */
export const RecoveryCodesStep = ({ codes }) => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [saved, setSaved] = useState(false);
  const text = codes.join('\n');

  // Reloading would silently discard the codes; make the browser ask first.
  useEffect(() => {
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const download = () => {
    const url = URL.createObjectURL(new Blob([`${text}\n`], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'recovery-codes.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4">
      <Alert variant="warning">{t('auth.mfa.codesWarning')}</Alert>
      <ul
        className="grid grid-cols-2 gap-2 rounded-2xl border border-line bg-surface-muted p-4 font-mono text-sm"
        aria-label={t('auth.mfa.codesLabel')}
      >
        {codes.map((code) => (
          <li key={code} className="select-all text-center tracking-wider">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap justify-center gap-2">
        <CopyButton value={text} />
        <Button variant="outline" size="sm" leftIcon={<Download className="size-4" />} onClick={download}>
          {t('auth.mfa.download')}
        </Button>
      </div>
      <Checkbox label={t('auth.mfa.codesSaved')} checked={saved} onChange={(event) => setSaved(event.target.checked)} />
      <Button
        variant="submit"
        size="lg"
        disabled={!saved}
        onClick={() => dispatch(finishEnrolment())}
        className="w-full"
      >
        {t('auth.mfa.continue')}
      </Button>
    </div>
  );
};
