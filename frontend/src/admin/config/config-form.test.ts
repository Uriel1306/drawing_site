import { configUpdateSchema, type SiteConfig } from '@shira/shared';
import { expect, it } from 'vitest';
import { detailFields, listChanges, priceFields, pricePreview, toForm, validateForm } from './config-form';

const config: SiteConfig = {
  pricing: {
    sizes: [
      { id: 'small', label: 'ציור קטן', dimensions: '13×18 ס״מ', priceIls: 100 },
      { id: 'large', label: 'ציור גדול', dimensions: 'A4', priceIls: 150 },
    ],
    frames: ['שחור'],
    extraFigureFeeIls: 50,
    maxFiguresPerImage: 5,
  },
  contact: { phone: '052-646-6930', email: 'a@example.test', whatsappUrl: 'https://wa.me/972526466930', turnaroundText: '7–10 ימי עסקים' },
  pickupLocation: 'חולון',
  updatedAt: 7,
};

it('starts without changes and is valid as loaded', () => {
  const form = toForm(config);
  expect(listChanges(config, form)).toEqual([]);
  const result = validateForm(form, config);
  expect(result.errors).toEqual({});
  expect(result.update).toMatchObject({ prices: { small: 100, large: 150 }, expectedUpdatedAt: 7 });
});

it('lists what will change, old and new', () => {
  const form = { ...toForm(config), 'prices.small': '120', pickupLocation: 'רמת גן' };
  expect(listChanges(config, form)).toEqual([
    { field: 'prices.small', label: 'ציור קטן', from: '100', to: '120' },
    { field: 'pickupLocation', label: 'מקום איסוף', from: 'חולון', to: 'רמת גן' },
  ]);
});

it.each(['', ' ', '0', '-5', '1.5', '1e3', 'abc'])('refuses the price %j', (price) => {
  const { update, errors } = validateForm({ ...toForm(config), 'prices.small': price }, config);
  expect(update).toBeNull();
  expect(Object.keys(errors)).toEqual(['prices.small']);
});

it('names every wrong field', () => {
  const form = { ...toForm(config), phone: '03-1234567', email: 'x', turnaroundText: ' ', maxFiguresPerImage: '21' };
  expect(Object.keys(validateForm(form, config).errors).sort()).toEqual(['email', 'maxFiguresPerImage', 'phone', 'turnaroundText']);
});

/** As pasted from another Hebrew page. */
const marked7to10 = '\u200f\u20667–10\u2069 ימי עסקים\u200e';

it('never takes invisible direction marks for a change, and never sends them', () => {
  const form = { ...toForm(config), turnaroundText: marked7to10, pickupLocation: '\u200fחולון' };
  expect(listChanges(config, form)).toEqual([]);
  expect(validateForm(form, config).update).toMatchObject({ turnaroundText: '7–10 ימי עסקים', pickupLocation: 'חולון' });

  // The same when the saved text is the one that contains them.
  const marked = { ...config, contact: { ...config.contact, turnaroundText: marked7to10 } };
  expect(listChanges(marked, toForm(config))).toEqual([]);
});

it('states ranges that the server really applies', () => {
  const valid = validateForm(toForm(config), config).update!;
  const accepts = (changes: object) => configUpdateSchema.safeParse({ ...valid, ...changes }).success;
  const ranges = Object.fromEntries(priceFields(config).map(({ name, range }) => [name, range!]));
  for (const [name, wrap] of [
    ['prices.small', (value: number) => ({ prices: { small: value, large: 150 } })],
    ['extraFigureFeeIls', (value: number) => ({ extraFigureFeeIls: value })],
    ['maxFiguresPerImage', (value: number) => ({ maxFiguresPerImage: value })],
  ] as const) {
    const [min, max] = ranges[name]!;
    expect([min - 1, min, max, max + 1].map((value) => accepts(wrap(value))), name).toEqual([false, true, true, false]);
  }
  for (const field of [...priceFields(config), ...detailFields()]) expect(field.hint, field.name).toBeTruthy();
});

it('previews a price from what is typed, and only when it makes sense', () => {
  const form = toForm(config);
  expect(pricePreview(config, form)).toEqual({ label: 'ציור קטן', totalIls: 150 });
  expect(pricePreview(config, { ...form, 'prices.small': '1200', extraFigureFeeIls: '70' })?.totalIls).toBe(1270);
  const nonsense: Record<string, string>[] = [{ 'prices.small': '' }, { 'prices.small': '0' }, { extraFigureFeeIls: 'x' }, { maxFiguresPerImage: '1' }];
  for (const change of nonsense) {
    expect(pricePreview(config, { ...form, ...change })).toBeNull();
  }
});
