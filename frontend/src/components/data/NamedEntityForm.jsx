import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Alert, Input, Switch, Textarea } from '@/components/ui';
import { useApplyFieldErrors } from '@/hooks/useApplyFieldErrors';
import { FormActions, ServerError } from './FormParts';

const NAME_MIN = 2;
const NAME_MAX = 100;
const DESCRIPTION_MAX = 500;

/** Form shared by roles and departments: both are "a name, a description and an active flag". */
export const NamedEntityForm = ({ initial, onSubmit, onCancel, isSubmitting, serverError, lockedHintKey }) => {
  const { t } = useTranslation();

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(NAME_MIN, t('validation.min', { count: NAME_MIN }))
          .max(NAME_MAX, t('validation.max', { count: NAME_MAX })),
        description: z
          .string()
          .trim()
          .max(DESCRIPTION_MAX, t('validation.max', { count: DESCRIPTION_MAX })),
        isActive: z.boolean(),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: initial?.name ?? '',
      description: initial?.description ?? '',
      isActive: initial?.isActive ?? true,
    },
  });
  useApplyFieldErrors(serverError, setError);

  const isLocked = Boolean(initial?.isSystem);

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {isLocked && lockedHintKey && <Alert variant="info">{t(lockedHintKey)}</Alert>}
      <ServerError error={serverError} />
      <Input
        label={t('fields.name')}
        required
        autoFocus
        readOnly={isLocked}
        error={errors.name?.message}
        {...register('name')}
      />
      <Textarea label={t('fields.description')} error={errors.description?.message} {...register('description')} />
      {/* readOnly/preventDefault instead of disabled: react-hook-form drops disabled fields from the submitted values. */}
      <Switch
        label={t('fields.active')}
        hint={t('fields.activeHint')}
        aria-readonly={isLocked}
        onClick={isLocked ? (event) => event.preventDefault() : undefined}
        className={isLocked ? 'opacity-60' : undefined}
        {...register('isActive')}
      />
      <FormActions onCancel={onCancel} isSubmitting={isSubmitting} />
    </form>
  );
};
