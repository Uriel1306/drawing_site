import { MAX_GALLERY_ALT_LENGTH } from '@shira/shared';

const ORIGINAL = 'צילום מקורי';
const DRAWING = 'דיוקן בעיפרון';
const OF = ' של ';

/** Leaves room for the words added in front. */
export const MAX_DESCRIPTION_LENGTH = MAX_GALLERY_ALT_LENGTH - Math.max(ORIGINAL.length, DRAWING.length) - OF.length;

const REPEATED = /^(?:צילום|תמונה|ציור|דיוקן)(?: מקורי| עיפרון| בעיפרון)? של(?: |$)/;

/** The alt texts of both pictures from one description. Blank gives neutral texts, because the server needs both. */
export function describePair(description: string): { originalAlt: string; drawingAlt: string } {
  const subject = description.trim().replace(REPEATED, '').trim();
  if (!subject) return { originalAlt: ORIGINAL, drawingAlt: DRAWING };
  return { originalAlt: `${ORIGINAL}${OF}${subject}`, drawingAlt: `${DRAWING}${OF}${subject}` };
}
