import { MAX_GALLERY_ALT_LENGTH, newGalleryPairSchema } from '@shira/shared';
import { expect, it } from 'vitest';
import { describePair, MAX_DESCRIPTION_LENGTH } from './alts';

const dimensions = { smallWidth: 1, width: 1, height: 1 };

it('makes both descriptions from one', () => {
  expect(describePair(' כלב חום בדשא ')).toEqual({ originalAlt: 'צילום מקורי של כלב חום בדשא', drawingAlt: 'דיוקן בעיפרון של כלב חום בדשא' });
});

it.each(['צילום של כלב', 'תמונה של כלב', 'ציור של כלב', 'ציור עיפרון של כלב', 'דיוקן של כלב', 'צילום מקורי של כלב'])('does not repeat itself for %j', (text) => {
  expect(describePair(text).originalAlt).toBe('צילום מקורי של כלב');
});

it('keeps words that only look like a prefix', () => {
  expect(describePair('ציורית של הים').originalAlt).toBe('צילום מקורי של ציורית של הים');
});

it('uses neutral texts when blank', () => {
  for (const text of ['', '  ', 'צילום של ']) expect(describePair(text)).toEqual({ originalAlt: 'צילום מקורי', drawingAlt: 'דיוקן בעיפרון' });
});

it('always fits what the server accepts', () => {
  const alts = describePair('א'.repeat(MAX_DESCRIPTION_LENGTH));
  expect(newGalleryPairSchema.safeParse({ ...alts, original: dimensions, drawing: dimensions }).success).toBe(true);
  expect(Math.max(alts.originalAlt.length, alts.drawingAlt.length)).toBe(MAX_GALLERY_ALT_LENGTH);
});
