import { Eye } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/DataTable';
import { TableToolbar } from '@/components/data/TableToolbar';
import { useTableView } from '@/components/data/useTableView';
import { Badge, Button, Modal, PageHeader, SearchInput, Select } from '@/components/ui';
import { API_PATHS, SEARCH_DEBOUNCE_MS } from '@/config/constants';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useInfiniteList } from '@/hooks/useInfiniteList';
import { formatDateTime, prettyJson } from '@/lib/format';

const ENTITY_TYPES = ['USER', 'ROLE', 'DEPARTMENT', 'ROLE_DEPARTMENT', 'SCREEN_ACCESS', 'SESSION'];
const ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT'];
const ACTION_VARIANT = {
  CREATE: 'success',
  UPDATE: 'brand',
  DELETE: 'danger',
  LOGIN: 'neutral',
  LOGOUT: 'neutral',
};

const JsonBlock = ({ title, value }) => (
  <div className="min-w-0">
    <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-content-muted">{title}</h3>
    <pre className="scrollbar-thin max-h-72 overflow-auto rounded-xl border border-line bg-surface-muted p-3 text-xs text-content">
      {prettyJson(value) || '—'}
    </pre>
  </div>
);

export const AuditLogsPage = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const [performedBy, setPerformedBy] = useState('');
  const [selected, setSelected] = useState(null);
  const debouncedPerformedBy = useDebouncedValue(performedBy.trim(), SEARCH_DEBOUNCE_MS);

  const list = useInfiniteList({
    queryKey: ['audit-logs'],
    path: API_PATHS.auditLogs,
    params: { entityType, action, performedBy: debouncedPerformedBy },
  });

  const entityOptions = useMemo(
    () => ENTITY_TYPES.map((value) => ({ value, label: t(`audit.entities.${value}`) })),
    [t],
  );
  const actionOptions = useMemo(() => ACTIONS.map((value) => ({ value, label: t(`audit.actions.${value}`) })), [t]);

  const columns = useMemo(
    () => [
      {
        key: 'time',
        header: t('audit.time'),
        sortable: true,
        sortKey: 'performedAt',
        tooltip: (row) => formatDateTime(row.performedAt, locale),
        className: 'w-48 shrink-0',
        cell: (row) => <span className="truncate">{formatDateTime(row.performedAt, locale)}</span>,
      },
      {
        key: 'who',
        header: t('audit.performedBy'),
        sortable: true,
        sortKey: 'performedBy',
        tooltip: (row) => row.performedBy,
        className: 'flex-1',
        cell: (row) => <span className="truncate font-medium">{row.performedBy}</span>,
      },
      {
        key: 'action',
        header: t('audit.action'),
        className: 'w-36 shrink-0',
        cell: (row) => (
          <Badge variant={ACTION_VARIANT[row.action] ?? 'neutral'}>
            {t(`audit.actions.${row.action}`, row.action)}
          </Badge>
        ),
      },
      {
        key: 'entity',
        header: t('audit.entity'),
        className: 'flex-1',
        hideBelow: 'sm',
        cell: (row) => (
          <span className="truncate">
            {t(`audit.entities.${row.entityType}`, row.entityType)}{' '}
            <span className="text-content-muted">#{row.entityId.slice(0, 8)}</span>
          </span>
        ),
      },
      {
        key: 'ip',
        header: t('audit.ip'),
        className: 'w-40 shrink-0',
        hideBelow: 'xl',
        cell: (row) => <span className="truncate text-content-muted">{row.ipAddress ?? '—'}</span>,
      },
    ],
    [t, locale],
  );

  const view = useTableView({ name: 'audit-logs', columns, rows: list.rows });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('audit.title')} description={t('audit.subtitle')} />

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput
          value={performedBy}
          onValueChange={setPerformedBy}
          placeholder={t('audit.performedByPlaceholder')}
        />
        <Select
          aria-label={t('audit.entity')}
          wrapperClassName="sm:w-52"
          placeholder={t('audit.allEntities')}
          options={entityOptions}
          value={entityType}
          onChange={(event) => setEntityType(event.target.value)}
        />
        <Select
          aria-label={t('audit.action')}
          wrapperClassName="sm:w-44"
          placeholder={t('audit.allActions')}
          options={actionOptions}
          value={action}
          onChange={(event) => setAction(event.target.value)}
        />
        <TableToolbar {...view.toolbar} />
      </div>

      <DataTable
        ariaLabel={t('audit.title')}
        columns={view.columns}
        rows={view.rows}
        sort={view.sort}
        onSortChange={view.setSort}
        isLoading={list.isLoading}
        isError={list.isError}
        onRetry={() => void list.refetch()}
        hasNextPage={list.hasNextPage}
        isFetchingNextPage={list.isFetchingNextPage}
        nextPageFailed={list.isNextPageError}
        fetchNextPage={() => void list.fetchNextPage()}
        renderActions={(row) => (
          <Button variant="ghost" size="iconSm" aria-label={t('audit.viewChanges')} onClick={() => setSelected(row)}>
            <Eye className="size-4" />
          </Button>
        )}
      />

      <Modal open={selected !== null} onClose={() => setSelected(null)} title={t('audit.changesTitle')} size="lg">
        {selected && (
          <div className="flex flex-col gap-4">
            <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-content-muted">{t('audit.performedBy')}</dt>
                <dd className="font-medium">{selected.performedBy}</dd>
              </div>
              <div>
                <dt className="text-content-muted">{t('audit.time')}</dt>
                <dd className="font-medium">{formatDateTime(selected.performedAt, locale)}</dd>
              </div>
              <div>
                <dt className="text-content-muted">{t('audit.action')}</dt>
                <dd className="font-medium">{t(`audit.actions.${selected.action}`, selected.action)}</dd>
              </div>
              <div>
                <dt className="text-content-muted">{t('audit.requestId')}</dt>
                <dd className="break-all font-mono text-xs">{selected.requestId ?? '—'}</dd>
              </div>
            </dl>
            {selected.oldValues || selected.newValues ? (
              <div className="grid gap-4 md:grid-cols-2">
                <JsonBlock title={t('audit.before')} value={selected.oldValues} />
                <JsonBlock title={t('audit.after')} value={selected.newValues} />
              </div>
            ) : (
              <p className="text-sm text-content-muted">{t('audit.noChanges')}</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AuditLogsPage;
