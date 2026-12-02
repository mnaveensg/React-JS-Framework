import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ConfirmDialog, Modal, PageHeader, SearchInput } from '@/components/ui';
import { SEARCH_DEBOUNCE_MS } from '@/config/constants';
import { usePermission } from '@/features/auth/usePermission';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useErrorMessage, useToast } from '@/hooks/useFeedback';
import { useInfiniteList } from '@/hooks/useInfiniteList';

import { toApiError } from '@/lib/errors';
import { DataTable } from './DataTable';
import { TableToolbar } from './TableToolbar';
import { useTableView } from './useTableView';

/** Props every create/edit form receives from CrudPage. */

// A change to one entity can alter what others display (counts, dropdowns), so all list roots are marked stale.
// Only mounted queries refetch; the rest refetch when next opened.
const RELATED_QUERY_KEYS = ['lookups', 'overview', 'users', 'roles', 'departments', 'role-departments'];

/**
 * One reusable master screen: search, filters, lazy table, create/edit modal and delete confirmation, with
 * read/write permissions applied. Entities only provide columns, a form and their API path.
 */
export const CrudPage = ({
  i18nPrefix,
  screenKey,
  queryKey,
  path,
  api,
  columns,
  renderForm,
  getRowLabel,
  getDeleteParams,
  renderFilters,
  filterParams,
  allowEdit = true,
  canDeleteRow,
  canEditRow,
  renderRowActions,
  modalSize = 'md',
}) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const { canWrite } = usePermission(screenKey);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search.trim(), SEARCH_DEBOUNCE_MS);
  const [modal, setModal] = useState(null);
  const [rowToDelete, setRowToDelete] = useState(null);

  const list = useInfiniteList({
    queryKey: [queryKey],
    path,
    params: { ...filterParams, search: debouncedSearch },
  });

  const view = useTableView({ name: i18nPrefix, columns, rows: list.rows });

  const refresh = () =>
    Promise.all([queryKey, ...RELATED_QUERY_KEYS].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

  const save = useMutation({
    mutationFn: ({ id, values }) => (id === null ? api.create(values) : api.update(id, values)),
    onSuccess: async (_result, { id }) => {
      await refresh();
      toast('success', t(id === null ? `${i18nPrefix}.created` : `${i18nPrefix}.updated`));
      setModal(null);
    },
  });

  const remove = useMutation({
    mutationFn: (id) => api.remove(id),
    onSuccess: async () => {
      await refresh();
      toast('success', t(`${i18nPrefix}.deleted`));
      setRowToDelete(null);
    },
    onError: (error) => {
      toast('error', errorMessage(error));
      setRowToDelete(null);
    },
  });

  const editingRow = modal?.mode === 'edit' ? modal.row : null;
  const closeModal = () => {
    save.reset();
    setModal(null);
  };

  const showActions = canWrite;
  const renderActions = showActions
    ? (row) => (
        <div className="flex items-center gap-1">
          {renderRowActions?.(row)}
          {allowEdit && (canEditRow?.(row) ?? true) && (
            <Button
              variant="ghost"
              size="iconSm"
              aria-label={`${t('common.edit')} ${getRowLabel(row)}`}
              onClick={() => setModal({ mode: 'edit', row })}
            >
              <Pencil className="size-4" />
            </Button>
          )}
          {(canDeleteRow?.(row) ?? true) && (
            <Button
              variant="ghost"
              size="iconSm"
              aria-label={`${t('common.delete')} ${getRowLabel(row)}`}
              className="hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
              onClick={() => setRowToDelete(row)}
            >
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      )
    : undefined;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t(`${i18nPrefix}.title`)}
        description={t(`${i18nPrefix}.subtitle`)}
        actions={
          canWrite && (
            <Button variant="add" leftIcon={<Plus className="size-4" />} onClick={() => setModal({ mode: 'create' })}>
              {t(`${i18nPrefix}.create`)}
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={search} onValueChange={setSearch} placeholder={t(`${i18nPrefix}.searchPlaceholder`)} />
        {renderFilters?.()}
        <TableToolbar {...view.toolbar} />
      </div>

      <DataTable
        ariaLabel={t(`${i18nPrefix}.title`)}
        columns={view.columns}
        rows={view.rows}
        sort={view.sort}
        onSortChange={view.setSort}
        total={list.total}
        isLoading={list.isLoading}
        isError={list.isError}
        onRetry={() => void list.refetch()}
        hasNextPage={list.hasNextPage}
        isFetchingNextPage={list.isFetchingNextPage}
        nextPageFailed={list.isNextPageError}
        fetchNextPage={() => void list.fetchNextPage()}
        renderActions={renderActions}
      />

      <Modal
        open={modal !== null}
        onClose={closeModal}
        title={t(modal?.mode === 'edit' ? `${i18nPrefix}.editTitle` : `${i18nPrefix}.createTitle`)}
        size={modalSize}
        busy={save.isPending}
      >
        {modal &&
          renderForm({
            initial: editingRow,
            isSubmitting: save.isPending,
            serverError: save.error ? toApiError(save.error) : null,
            onCancel: closeModal,
            onSubmit: (values) => save.mutate({ id: editingRow?.id ?? null, values }),
          })}
      </Modal>

      <ConfirmDialog
        open={rowToDelete !== null}
        title={t(`${i18nPrefix}.deleteTitle`)}
        message={
          rowToDelete
            ? t(`${i18nPrefix}.deleteMessage`, { name: getRowLabel(rowToDelete), ...getDeleteParams?.(rowToDelete) })
            : ''
        }
        loading={remove.isPending}
        onCancel={() => setRowToDelete(null)}
        onConfirm={() => rowToDelete && remove.mutate(rowToDelete.id)}
      />
    </div>
  );
};
