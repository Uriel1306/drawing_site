// Pure part of the gallery import, so it can be tested without a database.

/**
 * @typedef {{ file: string, key: string }} SeedFile
 * @typedef {{ smallWidth: number, width: number, height: number, small: SeedFile, large: SeedFile }} SeedImage
 * @typedef {{ id: string, originalAlt: string, drawingAlt: string, original: SeedImage, drawing: SeedImage }} SeedPair
 */

const KEY = /^public-gallery\/[0-9a-f-]{36}\.webp$/;
const FILE = /^[\w-]+\.webp$/;

const quote = (/** @type {string} */ text) => `'${text.replaceAll("'", "''")}'`;

/** @param {SeedPair[]} pairs @returns {SeedFile[]} */
export const seedFiles = (pairs) =>
  pairs.flatMap(({ original, drawing }) => [original.small, original.large, drawing.small, drawing.large]);

/** One statement for all pairs, in manifest order. Repeating it adds nothing. @param {SeedPair[]} pairs @param {number} now */
export function seedSql(pairs, now) {
  for (const { file, key } of seedFiles(pairs)) {
    if (!FILE.test(file) || !KEY.test(key)) throw new Error(`Bad file or key in the manifest: ${file} ${key}`);
  }
  const rows = pairs.map(({ id, originalAlt, drawingAlt, original, drawing }, index) => {
    if (!originalAlt.trim() || !drawingAlt.trim()) throw new Error(`Pair ${id} has no description in the manifest`);
    const numbers = [original.smallWidth, original.width, original.height, drawing.smallWidth, drawing.width, drawing.height];
    if (!numbers.every((value) => Number.isInteger(value) && value > 0)) throw new Error(`Pair ${id} has bad dimensions`);
    const texts = [id, originalAlt, drawingAlt, original.small.key, original.large.key, drawing.small.key, drawing.large.key];
    return `(${[...texts.map(quote), ...numbers, index + 1, now].join(', ')})`;
  });
  return `INSERT INTO gallery_items (id, original_alt, drawing_alt, original_small_key, original_large_key, drawing_small_key,
  drawing_large_key, original_small_width, original_width, original_height, drawing_small_width, drawing_width, drawing_height,
  sort_order, created_at) VALUES
${rows.join(',\n')}
ON CONFLICT (id) DO NOTHING;
`;
}
