import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, parsePreferences, preferenceAttributes, type Preferences } from './preferences';

const custom: Preferences = { textSize: 'x-large', contrast: true, grayscale: true, underlineLinks: true, pauseMotion: true };

describe('parsePreferences', () => {
  it('reads what was saved', () => {
    expect(parsePreferences(JSON.stringify(custom))).toEqual(custom);
  });

  it.each([null, '', '{oops', 'null', '[]', '{"textSize":"huge"}', '{"textSize":"large","contrast":"yes"}'])(
    'falls back to the defaults for %s',
    (raw) => {
      expect(parsePreferences(raw)).toEqual(DEFAULT_PREFERENCES);
    },
  );
});

describe('preferenceAttributes', () => {
  it('sets nothing by default', () => {
    expect(Object.values(preferenceAttributes(DEFAULT_PREFERENCES)).every((value) => value === null)).toBe(true);
  });

  it('names every active preference', () => {
    expect(preferenceAttributes(custom)).toEqual({
      'data-text': 'x-large',
      'data-contrast': 'high',
      'data-grayscale': 'on',
      'data-links': 'underline',
      'data-motion': 'paused',
    });
  });
});
