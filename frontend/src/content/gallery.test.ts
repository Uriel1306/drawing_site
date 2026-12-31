import { describe, expect, it } from 'vitest';
import { GALLERY, HERO_PAIR } from './gallery';
import generated from './gallery.generated.json';

describe('gallery content', () => {
  it('describes every imported pair and gives none a name', () => {
    expect(GALLERY).toHaveLength(generated.length);
    for (const pair of GALLERY) {
      expect(pair).not.toHaveProperty('title');
      expect(pair.originalAlt).toMatch(/^צילום/);
      expect(pair.drawingAlt).toMatch(/^ציור עיפרון/);
    }
    expect(HERO_PAIR).toBeDefined();
  });
});
