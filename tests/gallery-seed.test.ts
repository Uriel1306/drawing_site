import { describe, expect, it } from 'vitest';
import { seedFiles, seedSql, type SeedPair } from '../scripts/lib/gallery-seed.mjs';
import { listGallery } from '../backend/src/services/gallery';
import manifest from '../seed/gallery/manifest.json?raw';
import { createTestDb } from './helpers/d1';

const pairs = JSON.parse(manifest) as (SeedPair & { example: number })[];

describe('gallery seed', () => {
  it('imports all 8 pairs once, with pair 8 at the top of the home page', async () => {
    const db = createTestDb();
    for (const now of [1, 2]) await db.prepare(seedSql(pairs, now)).run();
    const items = await listGallery(db);
    expect(items.map((item) => item.id)).toEqual(pairs.map((pair) => pair.id));
    expect(pairs.map((pair) => pair.example)).toEqual([8, 1, 2, 3, 4, 5, 6, 7]);
    for (const item of items) {
      expect(item.originalAlt).toMatch(/^צילום/);
      expect(item.drawingAlt).toMatch(/^ציור עיפרון/);
    }
    expect(new Set(seedFiles(pairs).map(({ key }) => key)).size).toBe(32);
  });

  it('refuses a manifest that is not finished or not safe', () => {
    const pair: SeedPair = pairs[0]!;
    expect(() => seedSql([{ ...pair, drawingAlt: '' }], 1)).toThrow('description');
    const unsafe = { ...pair.original, small: { file: '../x.webp', key: pair.original.small.key } };
    expect(() => seedSql([{ ...pair, original: unsafe }], 1)).toThrow('Bad file');
    expect(seedSql([{ ...pair, originalAlt: "a'); DROP TABLE x; --" }], 1)).toContain("'a''); DROP TABLE x; --'");
  });
});
