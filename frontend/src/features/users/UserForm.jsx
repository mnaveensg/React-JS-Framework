import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { FormActions, ServerError } from '@/components/data/FormParts';
import { useApplyFieldErrors } from '@/hooks/useApplyFieldErrors';
import { Input, PasswordInput, Select, Switch } from '@/components/ui';
import { useDepartmentOptions, useRoleOptions } from '@/features/lookups/useLookups';

const MIN_PASSWORD_LENGTH = 10;
// Mirrors the server policy (backend users.schemas.js); the server remains the authority.
const isStrongPassword = (value) =>
  value.length >= MIN_PASSWORD_LENGTH && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value);

export const UserForm = ({ initial, onSubmit, onCancel, isSubmitting, serverError }) => {
  const { t } = useTranslation();
  const isEdit = initial !== null;

  const schema = useMemo(
    () =>
      z.object({
        username: isEdit
          ? z.string()
          : z
              .string()
              .trim()
              .min(3, t('validation.min', { count: 3 }))
              .max(100, t('validation.max', { count: 100 }))
              .regex(/^[a-zA-Z0-9._-]+$/, t('validation.usernamePattern')),
        // On edit an empty password means "keep the current one".
        password: isEdit
          ? z.string().refine((value) => value === '' || isStrongPassword(value), t('validation.passwordRules'))
          : z.string().refine(isStrongPassword, t('validation.passwordRules')),
        fullName: z
          .string()
          .trim()
          .min(1, t('validation.required'))
          .max(150, t('validation.max', { count: 150 })),
        email: z
          .string()
          .trim()
          .pipe(z.email(t('validation.email'))),
        departmentId: z.string().min(1, t('validation.required')),
        roleId: z.string().min(1, t('validation.required')),
        isActive: z.boolean(),
      }),
    [t, isEdit],
  );

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      username: initial?.username ?? '',
      password: '',
      fullName: initial?.fullName ?? '',
      email: initial?.email ?? '',
      departmentId: initial ? String(initial.departmentId) : '',
      roleId: initial ? String(initial.roleId) : '',
      isActive: initial?.isActive ?? true,
    },
  });
  useApplyFieldErrors(serverError, setError);

  const departmentId = useWatch({ control, name: 'departmentId' });
  const roleId = useWatch({ control, name: 'roleId' });
  const departments = useDepartmentOptions();
  const roles = useRoleOptions(departmentId ? Number(departmentId) : undefined);

  // An existing user keeps their current role as an option even if the mapping was removed later;
  // the server only re-checks the mapping when the role or department actually changes.
  const unchanged = initial !== null && departmentId === String(initial.departmentId);
  const roleOptions = useMemo(() => {
    const hasCurrent = initial && roles.options.some((option) => option.value === initial.roleId);
    return unchanged && initial && !hasCurrent
      ? [...roles.options, { value: initial.roleId, label: initial.roleName }]
      : roles.options;
  }, [roles.options, unchanged, initial]);

  // Drop a role selection that is not valid for the newly chosen department.
  useEffect(() => {
    if (roleId && roles.data && !roleOptions.some((option) => String(option.value) === roleId)) {
      setValue('roleId', '');
    }
  }, [roles.data, roleOptions, roleId, setValue]);

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={handleSubmit((values) =>
        onSubmit({
          username: values.username,
          password: values.password || undefined,
          fullName: values.fullName,
          email: values.email,
          departmentId: Number(values.departmentId),
          roleId: Number(values.roleId),
          isActive: values.isActive,
        }),
      )}
    >
      <ServerError error={serverError} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label={t('fields.fullName')}
          required
          autoFocus
          autoComplete="off"
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <Input
          label={t('fields.username')}
          required
          autoComplete="off"
          readOnly={isEdit}
          error={errors.username?.message}
          {...register('username')}
        />
      </div>
      <Input
        label={t('fields.email')}
        type="email"
        required
        autoComplete="off"
        error={errors.email?.message}
        {...register('email')}
      />
      <PasswordInput
        label={isEdit ? t('fields.newPassword') : t('fields.password')}
        required={!isEdit}
        autoComplete="new-password"
        hint={isEdit ? t('fields.passwordEditHint') : t('fields.passwordHint')}
        error={errors.password?.message}
        {...register('password')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label={t('fields.department')}
          required
          placeholder={t('fields.select')}
          options={departments.options}
          error={errors.departmentId?.message}
          {...register('departmentId')}
        />
        <Select
          label={t('fields.role')}
          required
          placeholder={departmentId ? t('fields.select') : t('fields.selectDepartmentFirst')}
          options={roleOptions}
          disabled={!departmentId}
          hint={t('users.roleDepartmentHint')}
          error={errors.roleId?.message}
          {...register('roleId')}
        />
      </div>
      <Switch label={t('fields.active')} hint={t('fields.activeHint')} {...register('isActive')} />
      <FormActions onCancel={onCancel} isSubmitting={isSubmitting} />
    </form>
  );
};
