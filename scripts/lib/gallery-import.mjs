// Pure parts of the gallery import, so they can be tested without a network.

const ALLOWED_HOST = 'files.cdn-files-a.com';
const KINDS = { 'original photo': 'original', 'pencil portrait': 'drawing' };
const LOGO_TYPE = 'logo (no background)';

/** Splits one CSV line; fields may be quoted. @param {string} line */
const splitLine = (line) =>
  [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
    ([, quoted, plain]) => quoted?.replaceAll('""', '"') ?? plain ?? '',
  );

/** The query is dropped: with it, the host may answer in another format. @param {string} text */
export function sourceUrl(text) {
  const url = new URL(text);
  if (url.protocol !== 'https:' || url.host !== ALLOWED_HOST) throw new Error(`Not an allowed image link: ${text}`);
  return `${url.origin}${url.pathname}`;
}

/**
 * Reads `type,example,url` rows. Stock images are skipped; anything incomplete throws.
 * @param {string} text
 * @returns {{ pairs: { example: number, original: string, drawing: string }[], logo: string }}
 */
export function parseImagesCsv(text) {
  const [header, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
  if (header !== 'type,example,url') throw new Error('Expected the columns type,example,url');

  /** @type {Map<number, Record<string, string>>} */
  const examples = new Map();
  let logo = '';

  for (const line of lines) {
    const [type = '', example = '', url = ''] = splitLine(line);
    if (type === LOGO_TYPE) logo = sourceUrl(url);
    const kind = KINDS[/** @type {keyof typeof KINDS} */ (type)];
    if (!kind) continue;

    if (!/^[1-9]\d*$/.test(example)) throw new Error(`Bad example number: ${line}`);
    const pair = examples.get(Number(example)) ?? {};
    if (pair[kind]) throw new Error(`Example ${example} has two images of type "${type}"`);
    pair[kind] = sourceUrl(url);
    examples.set(Number(example), pair);
  }

  if (!logo) throw new Error(`Missing row: ${LOGO_TYPE}`);
  const pairs = [...examples].map(([example, { original, drawing }]) => {
    if (!original || !drawing) throw new Error(`Example ${example} needs an original photo and a drawing`);
    return { example, original, drawing };
  });
  return { pairs: pairs.sort((a, b) => a.example - b.example), logo };
}

/** The format according to the leading bytes, or null. @param {Uint8Array} bytes */
export function imageType(bytes) {
  const ascii = (/** @type {number} */ from, /** @type {number} */ to) =>
    String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0xff && ascii(1, 3) === '\u00d8\u00ff') return 'jpeg';
  if (bytes[0] === 0x89 && ascii(1, 8) === 'PNG\r\n\x1a\n') return 'png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  return null;
}
