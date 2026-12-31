import { formatIls } from '../format';
import { FULFILLMENT_LABELS, FULFILLMENT_STATUSES, PAYMENT_LABELS, PAYMENT_STATUSES, SETTABLE_STATUSES } from '@shira/shared';
import { describe, expect, it, vi } from 'vitest';
import { copyText } from './copy-text';
import { contactMessages, defaultMessage, mailLink, whatsAppLink } from './messages';
import { loadCollapsed, saveCollapsed } from './sidebar';

const order = { orderNumber: 'SB-2026-ABCDEF', customer: { firstName: 'נועה' }, snapshot: { pickupLocation: 'חולון, סוקולוב 1' } };

describe('contact messages', () => {
  it('offers three and a free one, each with the order number and the customer’s name', () => {
    const messages = contactMessages(order);
    expect(messages.map(({ id }) => id)).toEqual(['received', 'photo', 'ready', 'free']);
    for (const { text, subject } of messages) {
      expect(text).toContain('SB-2026-ABCDEF');
      expect(text).toContain('נועה');
      expect(subject).toContain('SB-2026-ABCDEF');
    }
    // Agreed when the order was made, not today's setting.
    expect(messages[2]!.text).toContain('חולון, סוקולוב 1');
  });

  it.each([
    ['paid', 'new', 'received'],
    ['paid', 'awaiting_approval', 'photo'],
    ['paid', 'ready_for_pickup', 'ready'],
    ['paid', 'in_progress', 'free'],
    ['paid', 'completed', 'free'],
    ['paid', 'cancelled', 'free'],
    ['pending_payment', 'new', 'free'],
    ['cancelled', 'new', 'free'],
    ['failed', 'new', 'free'],
  ] as const)('for a %s, %s order preselects %s', (paymentStatus, fulfillmentStatus, expected) => {
    expect(defaultMessage({ paymentStatus, fulfillmentStatus })).toBe(expected);
  });

  it('builds links that keep every character of the text', () => {
    const text = 'שלום & תודה?\nSB-1 #2';
    const whatsApp = new URL(whatsAppLink('+972521234567', text));
    expect(whatsApp.origin + whatsApp.pathname).toBe('https://wa.me/972521234567');
    expect(whatsApp.searchParams.get('text')).toBe(text);
    const mail = mailLink('a+b@example.test', 'נושא & עוד', text);
    expect(mail).toMatch(/^mailto:a%2Bb@example\.test\?subject=/);
    expect(mail).not.toContain('+');
    expect(decodeURIComponent(mail.split('&body=')[1]!)).toBe(text.replaceAll('\n', '\r\n'));
  });
});

it('writes amounts with thousands separators', () => {
  expect([0, 100, 1600, 1234567].map(formatIls)).toEqual(['₪0', '₪100', '₪1,600', '₪1,234,567']);
});

describe('labels', () => {
  it('exist for every status, and only five can be chosen', () => {
    for (const status of FULFILLMENT_STATUSES) expect(FULFILLMENT_LABELS[status]).toBeTruthy();
    for (const status of PAYMENT_STATUSES) expect(PAYMENT_LABELS[status]).toBeTruthy();
    expect(SETTABLE_STATUSES).toHaveLength(5);
    expect(SETTABLE_STATUSES).not.toContain('new');
  });
});

describe('sidebar', () => {
  it('remembers the choice, and works without storage', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };
    expect(loadCollapsed(storage)).toBe(false);
    saveCollapsed(storage, true);
    expect(loadCollapsed(storage)).toBe(true);

    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    for (const unusable of [null, blocked]) {
      expect(loadCollapsed(unusable)).toBe(false);
      expect(() => saveCollapsed(unusable, true)).not.toThrow();
    }
  });
});

describe('copyText', () => {
  it('uses the clipboard, then the old command, then gives up', async () => {
    const write = vi.fn(async () => {});
    const legacy = vi.fn(() => true);
    expect(await copyText('x', { clipboard: { writeText: write }, legacy })).toBe(true);
    expect(legacy).not.toHaveBeenCalled();
    // Plain http, such as a phone on the home network, has no clipboard object.
    expect(await copyText('x', { clipboard: undefined, legacy })).toBe(true);
    const refused = { writeText: () => Promise.reject(new Error('denied')) };
    expect(await copyText('x', { clipboard: refused, legacy: () => false })).toBe(false);
  });
});
