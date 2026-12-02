import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { FieldShell } from './FieldShell';
import { CONTROL_BASE, controlBorder, useFieldIds } from './fieldUtils';

/** Works with react-hook-form: `<Input label="Name" error={errors.name?.message} {...register('name')} />`. */
export const Input = ({
  label,
  error,
  hint,
  leftIcon,
  rightSlot,
  wrapperClassName,
  className,
  id,
  required,
  ...props
}) => {
  const { fieldId, describedBy, invalid } = useFieldIds(id, error, hint);

  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint} required={required} className={wrapperClassName}>
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-content-muted">
            {leftIcon}
          </span>
        )}
        <input
          id={fieldId}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            CONTROL_BASE,
            controlBorder(invalid),
            'h-10 px-3',
            leftIcon && 'pl-10',
            rightSlot && 'pr-11',
            className,
          )}
          {...props}
        />
        {rightSlot && <span className="absolute inset-y-0 right-1.5 flex items-center">{rightSlot}</span>}
      </div>
    </FieldShell>
  );
};

export const PasswordInput = (props) => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);

  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      rightSlot={
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')}
          aria-pressed={visible}
          className="flex size-8 items-center justify-center rounded-lg text-content-muted hover:bg-surface-muted hover:text-content"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      }
    />
  );
};
