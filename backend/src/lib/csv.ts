/** Spreadsheets run a cell that starts like this as a formula, even after spaces. */
const FORMULA = /^\s*[=+\-@]|^[\t\r]/;

function cell(value: string | number | null): string {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && FORMULA.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** A CSV file that Excel opens correctly in Hebrew: without the byte order mark it guesses the wrong encoding. */
export const toCsv = (rows: (string | number | null)[][]): string =>
  `\uFEFF${rows.map((row) => `${row.map(cell).join(',')}\r\n`).join('')}`;
