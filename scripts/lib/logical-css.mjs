// Finds left/right CSS that would not flip in RTL (SPEC §6). Pure, so it can be tested.

const VALUE = String.raw`(?:\d|\[|\(|auto|px|full)`;
const CLASSES = [
  String.raw`(?:scroll-)?[mp][lr]-${VALUE}[\w./%\[\]()-]*`,
  String.raw`(?:left|right)-${VALUE}[\w./%\[\]()-]*`,
  String.raw`(?:text|float|clear)-(?:left|right)`,
  String.raw`rounded-(?:[lr]|[tb][lr])(?:-[\w\[\]().-]+)?`,
  String.raw`border-[lr](?:-[\w\[\]().-]+)?`,
].join('|');

const PHYSICAL = new RegExp(
  [
    // Tailwind classes: a whole token, after optional variants (`md:`), `!` or `-`.
    String.raw`(?<![\w-])-?(?:${CLASSES})(?![\w-])`,
    // CSS properties and their inline-style names.
    String.raw`(?<![\w-])(?:margin|padding|border|scroll-margin|scroll-padding)-(?:left|right)(?:-\w+)?(?=\s*:)`,
    String.raw`(?<![\w-])border-(?:top|bottom)-(?:left|right)-radius(?=\s*:)`,
    String.raw`(?<![\w-])(?:text-align|float|clear)\s*:\s*(?:left|right)\b`,
    String.raw`(?<![\w-])(?:margin|padding|border|scrollMargin|scrollPadding)(?:Left|Right)(?:[A-Z]\w*)?(?=\s*:)`,
    // `left: 0;` as a declaration on its own line; `scrollBy({ left })` and TypeScript's `left: number;` are fine.
    String.raw`(?<=^\s*)(?:left|right)\s*:(?!\s*number\s*;)[^;,]+;(?=\s*$)`,
  ].join('|'),
  'g',
);

/** @param {string} source @returns {{ line: number, text: string }[]} */
export function findPhysicalCss(source) {
  return source
    .split(/\r?\n/)
    .flatMap((text, index) => [...text.matchAll(PHYSICAL)].map((match) => ({ line: index + 1, text: match[0] })));
}
