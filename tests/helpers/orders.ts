import type { OrderRequestInput } from '../../shared/src';

type ItemInput = OrderRequestInput['items'][number];

export const photoKeys = (name: string) => ({
  raw: `private-orders/${name}.jpg`,
  display: `private-orders/${name}.jpg`,
  thumb: `private-orders/${name}-thumb.jpg`,
});

export const orderItem = (name: string, changes: Partial<ItemInput> = {}): ItemInput => ({
  objectKeys: photoKeys(name),
  sizeId: 'small',
  frame: 'שחור',
  selectedFiguresCount: 1,
  notes: '',
  ...changes,
});

/** A valid request for the seeded prices: ₪100 per small portrait. */
export const orderRequest = (names: string[], changes: Partial<OrderRequestInput> = {}): OrderRequestInput => ({
  customer: { firstName: 'נועה', lastName: 'לוי', phone: '052-123-4567', email: 'noa@example.test' },
  acceptedTerms: true,
  expectedTotalIls: names.length * 100,
  items: names.map((name) => orderItem(name)),
  ...changes,
});
