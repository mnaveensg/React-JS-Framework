import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Select, Skeleton } from '@/components/ui';
import { API_PATHS, SCREEN_KEYS } from '@/config/constants';
import { usePermission } from '@/features/auth/usePermission';
import { useRoleOptions } from '@/features/lookups/useLookups';
import { useErrorMessage, useToast } from '@/hooks/useFeedback';
import { apiGet, apiPut } from '@/lib/http';

const toDraft = (screens) =>
  Object.fromEntries(
    screens.map((screen) => [screen.screenId, { canRead: screen.canRead, canWrite: screen.canWrite }]),
  );

const isDirty = (screens, draft) =>
  screens.some(
    (screen) =>
      draft[screen.screenId]?.canRead !== screen.canRead || draft[screen.screenId]?.canWrite !== screen.canWrite,
  );

const AccessCheckbox = ({ checked, disabled, label, onChange }) => (
  <input
    type="checkbox"
    checked={checked}
    disabled={disabled}
    aria-label={label}
    onChange={(event) => onChange(event.target.checked)}
    className="size-5 cursor-pointer rounded-md border-line accent-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
  />
);

/** Remounted (via `key`) whenever the server data changes, so the draft always starts from the saved state. */
const AccessMatrixEditor = ({ matrix, canWrite }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [draft, setDraft] = useState(() => toDraft(matrix.screens));

  const locked = matrix.role.isSystem || !canWrite;
  const dirty = isDirty(matrix.screens, draft);

  const save = useMutation({
    mutationFn: () =>
      apiPut(`${API_PATHS.screenAccess}/${matrix.role.id}`, {
        permissions: matrix.screens.map((screen) => ({ screenId: screen.screenId, ...draft[screen.screenId] })),
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['screen-access', matrix.role.id], saved);
      toast('success', t('screenAccess.saved'));
    },
    onError: (error) => toast('error', errorMessage(error)),
  });

  const setRead = (screenId, value) =>
    setDraft((current) => ({
      ...current,
      [screenId]: { canRead: value, canWrite: value ? (current[screenId]?.canWrite ?? false) : false },
    }));
  const setWrite = (screenId, value) =>
    setDraft((current) => ({
      ...current,
      [screenId]: { canRead: value || (current[screenId]?.canRead ?? false), canWrite: value },
    }));

  const setAll = (key, value) =>
    setDraft((current) =>
      Object.fromEntries(
        matrix.screens.map((screen) => {
          const entry = current[screen.screenId] ?? { canRead: false, canWrite: false };
          const next =
            key === 'canRead'
              ? { canRead: value, canWrite: value ? entry.canWrite : false }
              : { canRead: value || entry.canRead, canWrite: value };
          return [screen.screenId, next];
        }),
      ),
    );

  const allRead = matrix.screens.every((screen) => draft[screen.screenId]?.canRead);
  const allWrite = matrix.screens.every((screen) => draft[screen.screenId]?.canWrite);

  return (
    <div className="flex flex-col gap-4">
      {matrix.role.isSystem && (
        <Alert variant="info">
          <span className="flex items-center gap-2">
            <Lock className="size-4 shrink-0" aria-hidden />
            {t('screenAccess.systemLocked')}
          </span>
        </Alert>
      )}

      <Card className="overflow-hidden">
        <div role="table" aria-label={t('screenAccess.title')}>
          <div
            role="row"
            className="flex items-center border-b border-line bg-surface-muted px-4 py-3 text-xs font-semibold uppercase tracking-wide text-content-muted"
          >
            <div role="columnheader" className="min-w-0 flex-1">
              {t('screenAccess.screen')}
            </div>
            <label role="columnheader" className="flex w-24 shrink-0 items-center justify-center gap-2 sm:w-32">
              <AccessCheckbox
                checked={allRead}
                disabled={locked}
                label={t('screenAccess.readAll')}
                onChange={(value) => setAll('canRead', value)}
              />
              {t('screenAccess.read')}
            </label>
            <label role="columnheader" className="flex w-24 shrink-0 items-center justify-center gap-2 sm:w-32">
              <AccessCheckbox
                checked={allWrite}
                disabled={locked}
                label={t('screenAccess.writeAll')}
                onChange={(value) => setAll('canWrite', value)}
              />
              {t('screenAccess.write')}
            </label>
          </div>

          {matrix.screens.map((screen) => {
            const entry = draft[screen.screenId] ?? { canRead: false, canWrite: false };
            const name = t(screen.nameKey);
            return (
              <div
                key={screen.screenId}
                role="row"
                className="flex items-center border-b border-line px-4 py-3 last:border-b-0 hover:bg-surface-muted/50"
              >
                <div role="cell" className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="truncate text-sm font-medium text-content">{name}</span>
                  <Badge variant="neutral" className="max-sm:hidden">
                    {t(screen.menuGroup === 'admin' ? 'nav.groupAdmin' : 'nav.groupMain')}
                  </Badge>
                </div>
                <div role="cell" className="flex w-24 shrink-0 justify-center sm:w-32">
                  <AccessCheckbox
                    checked={entry.canRead}
                    disabled={locked}
                    label={`${name}: ${t('screenAccess.read')}`}
                    onChange={(value) => setRead(screen.screenId, value)}
                  />
                </div>
                <div role="cell" className="flex w-24 shrink-0 justify-center sm:w-32">
                  <AccessCheckbox
                    checked={entry.canWrite}
                    disabled={locked}
                    label={`${name}: ${t('screenAccess.write')}`}
                    onChange={(value) => setWrite(screen.screenId, value)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-content-muted">
          {dirty ? t('screenAccess.unsaved') : t('screenAccess.writeImpliesRead')}
        </p>
        {!locked && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={!dirty || save.isPending}
              onClick={() => setDraft(toDraft(matrix.screens))}
            >
              {t('common.discard')}
            </Button>
            <Button variant="save" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
              {t('screenAccess.save')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export const ScreenAccessPage = () => {
  const { t } = useTranslation();
  const { canWrite } = usePermission(SCREEN_KEYS.screenAccess);
  const roles = useRoleOptions();
  const [roleId, setRoleId] = useState('');

  const matrix = useQuery({
    queryKey: ['screen-access', Number(roleId)],
    queryFn: ({ signal }) => apiGet(`${API_PATHS.screenAccess}/${roleId}`, undefined, signal),
    enabled: roleId !== '',
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('screenAccess.title')} description={t('screenAccess.subtitle')} />

      <Select
        label={t('screenAccess.selectRole')}
        placeholder={t('fields.select')}
        options={roles.options}
        value={roleId}
        onChange={(event) => setRoleId(event.target.value)}
        wrapperClassName="sm:max-w-sm"
      />

      {roleId === '' && (
        <Card>
          <EmptyState icon={<ShieldCheck className="size-7" />} title={t('screenAccess.noRole')} />
        </Card>
      )}
      {roleId !== '' && matrix.isPending && <Skeleton className="h-72 w-full rounded-2xl" />}
      {roleId !== '' && matrix.isError && (
        <Card>
          <EmptyState
            title={t('table.loadError')}
            action={
              <Button variant="outline" onClick={() => void matrix.refetch()}>
                {t('common.retry')}
              </Button>
            }
          />
        </Card>
      )}
      {matrix.data && (
        <AccessMatrixEditor key={`${roleId}-${matrix.dataUpdatedAt}`} matrix={matrix.data} canWrite={canWrite} />
      )}
    </div>
  );
};

export default ScreenAccessPage;
