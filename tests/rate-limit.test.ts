import { describe, expect, it } from 'vitest';
import { resolveClientIp } from '../backend/src/lib/client-ip';
import { checkRateLimit } from '../backend/src/lib/rate-limit';
import { createTestDb } from './helpers/d1';

const NOW = 1_800_000_000;

describe('checkRateLimit', () => {
  const hit = (db: D1Database, key: string, now: number) => checkRateLimit(db, key, 60, 900, now);

  it('allows the limit, blocks the next call, and resets with the window', async () => {
    const db = createTestDb();
    for (let call = 0; call < 60; call += 1) expect((await hit(db, 'a', NOW)).allowed).toBe(true);

    expect(await hit(db, 'a', NOW + 100)).toEqual({ allowed: false, retryAfterSeconds: 800 });
    expect((await hit(db, 'a', NOW + 899)).allowed).toBe(false);
    expect((await hit(db, 'a', NOW + 900)).allowed).toBe(true);
  });

  it('counts each key separately', async () => {
    const db = createTestDb();
    expect((await checkRateLimit(db, 'a', 1, 900, NOW)).allowed).toBe(true);
    expect((await checkRateLimit(db, 'a', 1, 900, NOW)).allowed).toBe(false);
    expect((await checkRateLimit(db, 'b', 1, 900, NOW)).allowed).toBe(true);
  });
});

describe('resolveClientIp', () => {
  const headers = (values: Record<string, string>) => new Headers(values);

  it('uses CF-Connecting-IP', () => {
    expect(resolveClientIp(headers({ 'CF-Connecting-IP': '203.0.113.7' }), 'production')).toBe('203.0.113.7');
  });

  it('falls back without trusting X-Forwarded-For', () => {
    const spoofed = headers({ 'X-Forwarded-For': '198.51.100.1' });
    expect(resolveClientIp(spoofed, 'local')).toBe('127.0.0.1');
    expect(resolveClientIp(spoofed, 'production')).toBe('unknown');
    expect(resolveClientIp(spoofed, undefined)).toBe('unknown');
  });
});
