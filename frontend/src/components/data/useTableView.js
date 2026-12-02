import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePersistentState } from '@/hooks/usePersistentState';
import { downloadCsv, toCsv } from '@/lib/csv';
import { fieldOf, sortRows } from '@/lib/sort';

const columnValue = (column, row) => column.sortValue?.(row) ?? fieldOf(row, column.sortKey ?? column.key);

/** Everything a table screen needs beyond fetching: sorting, show/hide columns (remembered) and CSV export. */
export const useTableView = ({ name, columns, rows }) => {
  const { t } = useTranslation();
  const [sort, setSort] = useState(null);
  const [hidden, setHidden] = usePersistentState(`app.columns.${name}`, []);

  const visibleColumns = useMemo(() => columns.filter((column) => !hidden.includes(column.key)), [columns, hidden]);

  const sortedRows = useMemo(() => {
    const column = columns.find((item) => (item.sortKey ?? item.key) === sort?.key);
    return sortRows(rows, sort, (row, key) => (column ? columnValue(column, row) : fieldOf(row, key)));
  }, [rows, sort, columns]);

  const toggleColumn = (key) => {
    if (!hidden.includes(key)) {
      // At least one column must stay, otherwise the table would be empty with no way to see why.
      if (columns.length - hidden.length > 1) setHidden([...hidden, key]);
    } else {
      setHidden(hidden.filter((item) => item !== key));
    }
  };

  const exportCsv = () => {
    const csv = toCsv(
      visibleColumns.map((column) => column.header),
      sortedRows.map((row) =>
        visibleColumns.map((column) => (column.csv ? column.csv(row) : columnValue(column, row))),
      ),
    );
    downloadCsv(`${name}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  return {
    sort,
    setSort,
    rows: sortedRows,
    columns: visibleColumns,
    toolbar: {
      columns,
      hidden,
      onToggleColumn: toggleColumn,
      onShowAllColumns: () => setHidden([]),
      onExport: exportCsv,
      exportLabel: t('table.export', { count: rows.length }),
      canExport: rows.length > 0,
    },
  };
};
