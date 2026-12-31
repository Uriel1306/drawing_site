export interface TextRun {
  text: string;
  numeric: boolean;
}

/** Paper sizes, single numbers, and ranges or dimensions such as `13×18`, `7–10` or a phone number. */
const NUMERIC = /([A-Z]\d+|\d+(?:[×x*–\-:./,]\d+)*)/;

/**
 * Splits Hebrew text around its numeric runs. Without isolation, RTL text shows `13×18` as `18×13`;
 * isolating the whole string instead would put the Hebrew unit on the wrong side.
 */
export const splitNumericRuns = (text: string): TextRun[] =>
  text
    .split(NUMERIC)
    .map((part, index) => ({ text: part, numeric: index % 2 === 1 }))
    .filter((part) => part.text !== '');
