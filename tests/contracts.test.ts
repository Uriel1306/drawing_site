import { describe, expect, it } from 'vitest';
import schema from '../migrations/0001_init.sql?raw';
import { FULFILLMENT_STATUSES, PAYMENT_STATUSES, UPLOAD_PURPOSES } from '../shared/src';

/** The quoted values of `<column> IN (...)` in the migration. */
function allowedValues(column: string): string[] {
  const list = schema.match(new RegExp(`CHECK \\(${column} IN \\(([^)]*)\\)`))?.[1] ?? '';
  return [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]!);
}

describe('shared enums match the database', () => {
  it.each([
    ['payment_status', PAYMENT_STATUSES],
    ['fulfillment_status', FULFILLMENT_STATUSES],
    ['purpose', UPLOAD_PURPOSES],
  ])('%s', (column, values) => {
    expect(allowedValues(column)).toEqual([...values]);
  });
});
