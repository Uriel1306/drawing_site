import { describe, expect, it } from 'vitest';
import { frameSwatch } from './frame-swatch';

describe('frameSwatch', () => {
  it.each(['שחור', 'לבן', 'עץ', ' עץ '])('knows %s', (label) => {
    expect(frameSwatch(label)).toMatch(/^#[0-9a-f]{6}$/);
  });

  it.each(['זהב', '', 'constructor'])('has no colour for %s', (label) => {
    expect(frameSwatch(label)).toBeNull();
  });
});
