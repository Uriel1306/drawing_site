import { describe, expect, it } from 'vitest';
import { formatIsraeliMobile, normalizeIsraeliMobile, toWhatsAppNumber } from '../shared/src';

describe('Israeli mobile numbers', () => {
  it.each([
    '0521234567',
    '052-123-4567',
    '052 123 4567',
    '+972521234567',
    '+972-52-123-4567',
    '972521234567',
    '00972 52 1234567',
    '+972 (0)52-1234567',
    '\u200e052-1234567\u200f',
  ])('stores %s in one form', (input) => {
    expect(normalizeIsraeliMobile(input)).toBe('+972521234567');
  });

  it.each(['', '03-1234567', '05212345', '05212345678', '+1 521234567', '0521234a67', '521234567', '+9720', '٠٥٢١٢٣٤٥٦٧'])(
    'refuses %s',
    (input) => {
      expect(normalizeIsraeliMobile(input)).toBeNull();
    },
  );

  it('formats for display and for wa.me', () => {
    expect(formatIsraeliMobile('+972521234567')).toBe('052-123-4567');
    expect(toWhatsAppNumber('+972521234567')).toBe('972521234567');
  });
});
