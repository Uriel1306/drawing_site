export interface TurnaroundFields {
  from: string;
  /** Empty when it is a single number of days. */
  to: string;
}

const UNIT = 'ימי עסקים';
const DAYS = /^[1-9]\d{0,2}$/;

/** The stored text, or an empty string while the numbers do not make sense; an empty text cannot be saved. */
export function formatTurnaround({ from, to }: TurnaroundFields): string {
  const [first, last] = [from.trim(), to.trim()];
  if (!DAYS.test(first)) return '';
  if (last === '') return `${first} ${UNIT}`;
  return DAYS.test(last) && Number(last) > Number(first) ? `${first}–${last} ${UNIT}` : '';
}

/** Null unless the numbers can rebuild the text exactly, so that opening the form never changes it. */
export function parseTurnaround(text: string): TurnaroundFields | null {
  const match = /^(\d+)(?:–(\d+))? /.exec(text);
  if (!match) return null;
  const fields = { from: match[1]!, to: match[2] ?? '' };
  return formatTurnaround(fields) === text ? fields : null;
}
