import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';

const FEEDBACK_MS = 2000;

/** Copies `value` to the clipboard and confirms it. Secrets are never logged or kept in state beyond the prop. */
export const CopyButton = ({ value, variant = 'outline', size = 'sm', ...props }) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const timer = useRef(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), FEEDBACK_MS);
    } catch {
      setCopied(false); // clipboard blocked: the value is still visible for manual copying
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      leftIcon={copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      onClick={() => void copy()}
      {...props}
    >
      <span aria-live="polite">{copied ? t('common.copied') : t('common.copy')}</span>
    </Button>
  );
};
