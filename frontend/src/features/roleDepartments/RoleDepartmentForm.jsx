import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { FormActions, ServerError } from '@/components/data/FormParts';
import { useApplyFieldErrors } from '@/hooks/useApplyFieldErrors';
import { Select } from '@/components/ui';
import { useDepartmentOptions, useRoleOptions } from '@/features/lookups/useLookups';

export const RoleDepartmentForm = ({ onSubmit, onCancel, isSubmitting, serverError }) => {
  const { t } = useTranslation();
  const roles = useRoleOptions();
  const departments = useDepartmentOptions();

  const schema = useMemo(
    () =>
      z.object({
        roleId: z.string().min(1, t('validation.required')),
        departmentId: z.string().min(1, t('validation.required')),
      }),
    [t],
  );

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: { roleId: '', departmentId: '' } });
  useApplyFieldErrors(serverError, setError);

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit((values) =>
        onSubmit({ roleId: Number(values.roleId), departmentId: Number(values.departmentId) }),
      )}
    >
      <ServerError error={serverError} />
      <Select
        label={t('fields.role')}
        required
        placeholder={t('fields.select')}
        options={roles.options}
        error={errors.roleId?.message}
        {...register('roleId')}
      />
      <Select
        label={t('fields.department')}
        required
        placeholder={t('fields.select')}
        options={departments.options}
        error={errors.departmentId?.message}
        {...register('departmentId')}
      />
      <FormActions onCancel={onCancel} isSubmitting={isSubmitting} />
    </form>
  );
};
