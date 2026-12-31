import { describe, expect, it } from 'vitest';
import { splitNumericRuns } from '../shared/src';

const runs = (text: string) =>
  splitNumericRuns(text)
    .filter((part) => part.numeric)
    .map((part) => part.text);

describe('splitNumericRuns', () => {
  it.each([
    ['13×18 ס״מ', ['13×18']],
    ['A4', ['A4']],
    ['דף A4 או 13×18', ['A4', '13×18']],
    ['7–10 ימי עסקים', ['7–10']],
    ['052-646-6930', ['052-646-6930']],
    ['עד 5 דמויות.', ['5']],
    ['בלי מספרים', []],
  ])('isolates the numbers in %s', (text, expected) => {
    expect(runs(text)).toEqual(expected);
    expect(
      splitNumericRuns(text)
        .map((part) => part.text)
        .join(''),
    ).toBe(text);
  });
});
