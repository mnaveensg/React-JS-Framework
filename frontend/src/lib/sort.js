/** Natural, case-insensitive ordering ("item 2" before "item 10"); the input array is not modified. */
export const sortRows = (rows, sort, getValue) => {
  if (!sort) return [...rows];
  const direction = sort.direction === 'asc' ? 1 : -1;
  return [...rows].sort(
    (left, right) =>
      direction *
      String(getValue(left, sort.key) ?? '').localeCompare(String(getValue(right, sort.key) ?? ''), undefined, {
        numeric: true,
        sensitivity: 'base',
      }),
  );
};

export const fieldOf = (row, key) => row[key];
