import { expect, it } from 'vitest';
import { formatTurnaround, parseTurnaround } from './turnaround';

it.each([
  ['7–10 ימי עסקים', { from: '7', to: '10' }],
  ['7 ימי עסקים', { from: '7', to: '' }],
  ['14–21 ימי עסקים', { from: '14', to: '21' }],
])('reads %j and writes back exactly the same', (text, fields) => {
  expect(parseTurnaround(text)).toEqual(fields);
  expect(formatTurnaround(fields)).toBe(text);
});

it.each(['עד שבועיים', '7-10 ימי עסקים', '7 – 10 ימי עסקים', '7–10 ימי עסקים ', '10–7 ימי עסקים', '07–10 ימי עסקים', '7–10 ימים', '0 ימי עסקים', ''])(
  'leaves %j as free text, because the fields could not rebuild it',
  (text) => {
    expect(parseTurnaround(text)).toBeNull();
  },
);

it.each([
  { from: '', to: '' },
  { from: '', to: '10' },
  { from: '10', to: '7' },
  { from: '7', to: '7' },
  { from: '0', to: '5' },
  { from: 'x', to: '' },
  { from: '7', to: '1.5' },
])('writes nothing for %j, so it cannot be saved', (fields) => {
  expect(formatTurnaround(fields)).toBe('');
});

it('accepts spaces around the numbers', () => {
  expect(formatTurnaround({ from: ' 7 ', to: ' 10' })).toBe('7–10 ימי עסקים');
});
