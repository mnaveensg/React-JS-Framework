import { describe, expect, it } from 'vitest';
import { escapeCsvCell, toCsv } from './csv';
import { fieldOf, sortRows } from './sort';

describe('csv', () => {
  it('quotes cells that contain separators, quotes or line breaks', () => {
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line\nbreak')).toBe('"line\nbreak"');
  });

  it('neutralises spreadsheet formulas in text but leaves numbers alone', () => {
    expect(escapeCsvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeCsvCell(-5)).toBe('-5');
  });

  it('renders empty values as empty cells and rows with CRLF', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          [null, undefined],
          [1, 'x'],
        ],
      ),
    ).toBe('a,b\r\n,\r\n1,x');
  });
});

describe('sortRows', () => {
  const rows = [{ name: 'item 10' }, { name: 'Item 2' }, { name: 'item 1' }];

  it('orders naturally and case-insensitively without mutating the input', () => {
    expect(sortRows(rows, { key: 'name', direction: 'asc' }, fieldOf).map((row) => row.name)).toEqual([
      'item 1',
      'Item 2',
      'item 10',
    ]);
    expect(rows[0]?.name).toBe('item 10');
  });

  it('reverses for descending and keeps order without a sort', () => {
    expect(sortRows(rows, { key: 'name', direction: 'desc' }, fieldOf)[0]?.name).toBe('item 10');
    expect(sortRows(rows, null, fieldOf)).toEqual(rows);
  });
});
