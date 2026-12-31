import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupOrphans } from '../backend/src/services/cleanup';
import { createTestDb } from './helpers/d1';
import { createTestR2 } from './helpers/r2';

const NOW = 1_800_000_000;
const HOUR = 3600;
const DAY = 24 * HOUR;
const EMPTY = { pathA: { deletedFiles: 0, failed: false }, pathB: { cancelledOrders: 0, deletedFiles: 0, failed: false } };

function setup() {
  const db = createTestDb();
  const r2 = createTestR2();

  const addUpload = async (name: string, age: number, orderId: string | null = null, purpose = 'order_raw') => {
    const key = `private-orders/${name}`;
    await r2.bucket.put(key, 'x');
    await db
      .prepare(
        `INSERT INTO pending_uploads (object_key, content_type, size_bytes, purpose, claimed_by_order_id, created_at)
         VALUES (?, 'image/jpeg', 1, ?, ?, ?)`,
      )
      .bind(key, purpose, orderId, NOW - age)
      .run();
  };

  const addOrder = async (id: string, status: string, age: number, paidAt: number | null = null) => {
    await db
      .prepare(
        `INSERT INTO orders (id, order_number, payment_status, customer_first_name, customer_email, customer_phone,
           subtotal_ils, total_ils, config_snapshot_json, payment_provider, created_at, paid_at)
         VALUES (?, ?, ?, 'a', 'a@example.test', '050', 100, 100, '{}', 'mock', ?, ?)`,
      )
      .bind(id, `SB-2026-${id}`, status, NOW - age, paidAt)
      .run();
    for (const [kind, purpose] of [['raw', 'order_raw'], ['display', 'order_display'], ['thumb', 'order_thumb']]) {
      await addUpload(`${id}-${kind}`, age, id, purpose);
    }
  };

  const run = () => cleanupOrphans({ db, storage: r2.bucket, now: NOW });
  const rowKeys = async () =>
    (await db.prepare('SELECT object_key FROM pending_uploads ORDER BY object_key').all<{ object_key: string }>()).results
      .map((row) => row.object_key.replace('private-orders/', ''));
  const objectKeys = () => [...r2.objects.keys()].map((key) => key.replace('private-orders/', '')).sort();
  const statusOf = async (id: string) =>
    (await db.prepare('SELECT payment_status FROM orders WHERE id = ?').bind(id).first<{ payment_status: string }>())
      ?.payment_status;

  return { db, r2, addUpload, addOrder, run, rowKeys, objectKeys, statusOf };
}

afterEach(() => vi.restoreAllMocks());

describe('path A: abandoned uploads', () => {
  it('removes only unclaimed uploads older than 48h', async () => {
    const { addUpload, addOrder, run, rowKeys, objectKeys } = setup();
    await addUpload('old', 49 * HOUR);
    await addUpload('fresh', 47 * HOUR);
    await addUpload('at-the-edge', 48 * HOUR + 60);
    await addOrder('live', 'pending_payment', 3 * DAY);

    expect((await run()).pathA).toEqual({ deletedFiles: 1, failed: false });
    const left = ['at-the-edge', 'fresh', 'live-display', 'live-raw', 'live-thumb'];
    expect(await rowKeys()).toEqual(left);
    expect(objectKeys()).toEqual(left);
  });

  it('removes more than 100 files in one run', async () => {
    const { addUpload, run, rowKeys, objectKeys } = setup();
    for (let index = 0; index < 150; index += 1) await addUpload(`f${index}`, 3 * DAY);

    expect((await run()).pathA.deletedFiles).toBe(150);
    expect(await rowKeys()).toEqual([]);
    expect(objectKeys()).toEqual([]);
  });

  it('keeps rows when R2 delete fails, still runs path B, and succeeds on retry', async () => {
    const { r2, addUpload, addOrder, run, rowKeys } = setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await addUpload('old', 3 * DAY);
    await addOrder('gone', 'pending_payment', 31 * DAY);
    r2.failNext('delete');

    const first = await run();
    expect(first.pathA).toEqual({ deletedFiles: 0, failed: true });
    expect(first.pathB).toEqual({ cancelledOrders: 1, deletedFiles: 3, failed: false });
    expect(await rowKeys()).toEqual(['old']);

    expect((await run()).pathA).toEqual({ deletedFiles: 1, failed: false });
    expect(await rowKeys()).toEqual([]);
  });
});

describe('path B: abandoned orders', () => {
  it('cancels pending orders older than 30 days and deletes their files', async () => {
    const { db, addOrder, run, objectKeys, statusOf } = setup();
    await addOrder('gone', 'pending_payment', 31 * DAY);
    await addOrder('recent', 'pending_payment', 29 * DAY);
    await addOrder('paid', 'paid', 90 * DAY, NOW - 90 * DAY);

    expect((await run()).pathB).toEqual({ cancelledOrders: 1, deletedFiles: 3, failed: false });
    expect(await statusOf('gone')).toBe('cancelled');
    expect(await statusOf('recent')).toBe('pending_payment');
    expect(await statusOf('paid')).toBe('paid');
    expect(objectKeys()).toEqual(['paid-display', 'paid-raw', 'paid-thumb', 'recent-display', 'recent-raw', 'recent-thumb']);
    expect(await db.prepare('SELECT COUNT(*) AS n FROM orders').first()).toEqual({ n: 3 });
  });

  it('retries a failed delete for an order it already cancelled', async () => {
    const { r2, addOrder, run, rowKeys, objectKeys, statusOf } = setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await addOrder('gone', 'pending_payment', 31 * DAY);
    r2.failNext('delete');

    expect((await run()).pathB).toEqual({ cancelledOrders: 1, deletedFiles: 0, failed: true });
    expect(await statusOf('gone')).toBe('cancelled');
    expect(await rowKeys()).toHaveLength(3);

    expect((await run()).pathB).toEqual({ cancelledOrders: 0, deletedFiles: 3, failed: false });
    expect(await rowKeys()).toEqual([]);
    expect(objectKeys()).toEqual([]);
  });

  it('never touches a cancelled order that was paid', async () => {
    const { addOrder, run, rowKeys, objectKeys } = setup();
    await addOrder('refunded', 'cancelled', 60 * DAY, NOW - 59 * DAY);

    expect(await run()).toEqual(EMPTY);
    expect(await rowKeys()).toHaveLength(3);
    expect(objectKeys()).toHaveLength(3);
  });
});

it('does nothing, and never calls R2 delete, when there is nothing to clean', async () => {
  const { r2, run } = setup();
  await r2.bucket.put('private-orders/_dev-emails/mail.html', 'x');
  const remove = vi.spyOn(r2.bucket, 'delete');

  expect(await run()).toEqual(EMPTY);
  expect(remove).not.toHaveBeenCalled();
  expect(r2.objects.has('private-orders/_dev-emails/mail.html')).toBe(true);
});
