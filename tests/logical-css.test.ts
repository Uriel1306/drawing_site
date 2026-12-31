import { describe, expect, it } from 'vitest';
import { findPhysicalCss } from '../scripts/lib/logical-css.mjs';

describe('findPhysicalCss', () => {
  it.each([
    'className="ml-4"',
    'className="p-2 md:-left-2"',
    "'hover:pr-[3px]'",
    '`text-left ${x}`',
    'className="rounded-tl-lg"',
    'className="rounded-r"',
    'className="border-l"',
    'className="border-r-2"',
    'className="float-right"',
    'className="!mr-auto"',
    'className="right-1/2"',
    'className="scroll-ml-2"',
    'margin-left: 4px;',
    '  left: 0;',
    'text-align: right;',
    'border-top-left-radius: 2px;',
    'style={{ marginLeft: 4 }}',
    'style={{ paddingRight: 4 }}',
    '@apply pl-2;',
  ])('reports %s', (line) => {
    expect(findPhysicalCss(line)).toHaveLength(1);
  });

  it.each([
    'copyright',
    'leftover-4',
    'bright-4',
    'className="ms-4 pe-2 start-0 text-start rounded-s border-e"',
    'padding-inline: env(safe-area-inset-left);',
    'track.scrollBy({ left: distance })',
    'const { left, right } = rect;',
    '  left: number;',
    'rect.right - track.right',
    'className="html-1"',
    'margin-inline-start: 1px;',
  ])('allows %s', (line) => {
    expect(findPhysicalCss(line)).toEqual([]);
  });

  it('gives the line number', () => {
    expect(findPhysicalCss('a\nb\n"ml-2"')).toEqual([{ line: 3, text: 'ml-2' }]);
  });
});
