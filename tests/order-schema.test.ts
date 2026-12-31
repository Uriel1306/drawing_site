import { describe, expect, it } from 'vitest';
import { missingEnvLines } from '../scripts/lib/env-file.mjs';
import { MAX_ITEM_NOTES_LENGTH, MAX_ITEMS_PER_ORDER, orderRequestSchema } from '../shared/src';
import { createTestDb } from './helpers/d1';
import { orderItem, orderRequest, photoKeys } from './helpers/orders';

const names = (count: number) => Array.from({ length: count }, (_, index) => `p${index}`);

describe('orderRequestSchema', () => {
  it('accepts a full order, trims it and normalises the phone', () => {
    const request = orderRequest(names(MAX_ITEMS_PER_ORDER));
    request.customer.firstName = '  נועה ';
    expect(orderRequestSchema.parse(request).customer).toEqual({
      firstName: 'נועה',
      lastName: 'לוי',
      phone: '+972521234567',
      email: 'noa@example.test',
    });
  });

  it('does not require a last name', () => {
    const { lastName: _, ...customer } = orderRequest(['a']).customer;
    expect(orderRequestSchema.parse(orderRequest(['a'], { customer })).customer.lastName).toBe('');
  });

  const valid = orderRequest(['a']);
  it.each<[string, unknown]>([
    ['no items', { ...valid, items: [] }],
    ['too many items', orderRequest(names(MAX_ITEMS_PER_ORDER + 1))],
    ['terms not accepted', { ...valid, acceptedTerms: false }],
    ['a general note', { ...valid, notes: 'x' }],
    ['a card number', { ...valid, customer: { ...valid.customer, cardNumber: '4580' } }],
    ['an ID number', { ...valid, customer: { ...valid.customer, idNumber: '1' } }],
    ['a price in an item', { ...valid, items: [{ ...orderItem('a'), price: 1 }] }],
    ['a detected figure count', { ...valid, items: [{ ...orderItem('a'), detectedFaces: 1 }] }],
    ['a long note', { ...valid, items: [orderItem('a', { notes: 'x'.repeat(MAX_ITEM_NOTES_LENGTH + 1) })] }],
    ['no figures', { ...valid, items: [orderItem('a', { selectedFiguresCount: 0 })] }],
    ['a landline', { ...valid, customer: { ...valid.customer, phone: '03-1234567' } }],
    ['a bad email', { ...valid, customer: { ...valid.customer, email: 'noa@' } }],
    ['a line break in a name', { ...valid, customer: { ...valid.customer, firstName: 'a\nBcc: x' } }],
    ['a foreign key', { ...valid, items: [orderItem('a', { objectKeys: { ...photoKeys('a'), raw: 'public-gallery/x' } })] }],
    ['the same photo twice', { ...valid, items: [orderItem('a'), orderItem('a')] }],
    ['a thumbnail used as the photo', { ...valid, items: [orderItem('a', { objectKeys: { ...photoKeys('a'), thumb: photoKeys('a').raw } })] }],
  ])('refuses %s', (_name, request) => {
    expect(orderRequestSchema.safeParse(request).success).toBe(false);
  });
});

describe('missingEnvLines', () => {
  it('lists only new keys and ignores comments', () => {
    const example = '# note\nA=1\nB=2\r\n# C=3\nD=\n';
    expect(missingEnvLines(example, 'A=changed\n#B=2\n')).toEqual(['B=2', 'D=']);
    expect(missingEnvLines(example, example)).toEqual([]);
  });
});

describe('the D1 test double', () => {
  it('rolls a batch back when one statement fails', async () => {
    const db = createTestDb();
    const insert = (key: string) =>
      db.prepare('INSERT INTO rate_limits (key, window_start, count) VALUES (?, 1, 1)').bind(key);
    await expect(db.batch([insert('a'), insert('a')])).rejects.toThrow('UNIQUE');
    expect((await db.prepare('SELECT * FROM rate_limits').all()).results).toEqual([]);
  });
});
