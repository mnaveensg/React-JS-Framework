import { Columns3, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, DropdownMenu, Tooltip } from '@/components/ui';

/** Column picker and CSV export for a table; state lives in `useTableView`. */
export const TableToolbar = ({
  columns,
  hidden,
  onToggleColumn,
  onShowAllColumns,
  onExport,
  exportLabel,
  canExport,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-2 sm:ml-auto">
      <DropdownMenu
        renderTrigger={({ open, toggle }) => (
          <Button
            variant="outline"
            leftIcon={<Columns3 className="size-4" />}
            onClick={toggle}
            aria-expanded={open}
            aria-haspopup="menu"
          >
            {t('table.columns')}
          </Button>
        )}
        items={[
          ...columns.map((column) => ({
            id: column.key,
            label: column.header,
            checked: !hidden.includes(column.key),
            onSelect: () => onToggleColumn(column.key),
          })),
          { id: '__all', label: t('table.showAllColumns'), disabled: hidden.length === 0, onSelect: onShowAllColumns },
        ]}
      />
      <Tooltip content={exportLabel}>
        <Button variant="outline" leftIcon={<Download className="size-4" />} onClick={onExport} disabled={!canExport}>
          {t('table.exportCsv')}
        </Button>
      </Tooltip>
    </div>
  );
};
