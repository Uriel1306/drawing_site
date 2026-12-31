import generated from './gallery.generated.json';

type GeneratedPair = (typeof generated)[number];

export interface GalleryPair extends Omit<GeneratedPair, 'example'> {
  id: string;
  originalAlt: string;
  drawingAlt: string;
}

/**
 * Written by hand, keyed by the example number in shira_site/images.csv. Only what the picture shows: no names,
 * relationships or breeds, because we do not know them. An example without a description is not shown.
 */
const DESCRIPTIONS: Record<number, Pick<GalleryPair, 'originalAlt' | 'drawingAlt'>> = {
  1: {
    originalAlt: 'צילום של גבר ואישה מחייכים מתחת לשמיים כחולים, והיא מרימה יד עם טבעת',
    drawingAlt: 'ציור עיפרון של הגבר והאישה המחייכים, במסגרת לבנה',
  },
  2: {
    originalAlt: 'צילום של כלב שחור קטן יושב על רצפה ומביט למעלה',
    drawingAlt: 'ציור עיפרון של הכלב השחור, במסגרת שחורה',
  },
  3: {
    originalAlt: 'צילום לילה של אדם מנשק על הלחי אדם מחייך',
    drawingAlt: 'ציור עיפרון של הנשיקה על הלחי, במסגרת לבנה',
  },
  4: {
    originalAlt: 'צילום של גבר ואישה יושבים ברכב, והיא משעינה את הראש על כף היד',
    drawingAlt: 'ציור עיפרון של הגבר והאישה, במסגרת עץ',
  },
  5: {
    originalAlt: 'צילום של אדם בעל זקן לבן, בחליפה ובמגבעת שחורה, מחייך הצידה',
    drawingAlt: 'ציור עיפרון של האדם במגבעת, במסגרת עץ',
  },
  6: {
    originalAlt: 'צילום ישן בגוון חום של אישה מביטה הצידה',
    drawingAlt: 'ציור עיפרון של האישה מהצילום הישן, במסגרת לבנה',
  },
  7: {
    originalAlt: 'צילום של כלב בהיר יושב בחוץ עם הלשון בחוץ',
    drawingAlt: 'ציור עיפרון של הכלב הבהיר, במסגרת לבנה עמוקה',
  },
  8: {
    originalAlt: 'צילום של כלב חום עם פנים לבנות ורתמה שחורה, שוכב בדשא גבוה',
    drawingAlt: 'ציור עיפרון של הכלב עם הרתמה, במסגרת לבנה עמוקה',
  },
};

/**
 * The only source of gallery images for every page. Phase 5 can switch it to D1 here.
 */
export const GALLERY: GalleryPair[] = generated.flatMap(({ example, ...images }) => {
  const description = DESCRIPTIONS[example];
  return description ? [{ id: String(example), ...description, ...images }] : [];
});

/** The drawing shown at the top of the home page. */
export const HERO_PAIR = GALLERY.find((pair) => pair.id === '8') ?? GALLERY[0];
