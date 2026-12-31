// Downloads the gallery images of the studio's previous site and stores optimised copies in seed/gallery/,
// from where scripts/import-gallery.mjs puts them into D1 and R2. Already done; kept for the record.
//
// Usage: node scripts/seed-gallery-from-csv.mjs shira_site/images.csv
//
// Writes seed/gallery/*.webp and the sizes in its manifest.json, and logo.webp, favicon.png and
// apple-touch-icon.png in frontend/public/. Nothing is written unless every image is valid.
// Descriptions are written by hand in the manifest: only what the picture shows, no names or relationships.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { imageType, parseImagesCsv, sourceUrl } from './lib/gallery-import.mjs';

const TIMEOUT_MS = 20_000;
const MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024;
const MIN_SHORT_EDGE = 300;
const PARALLEL = 4;
const QUALITIES = [80, 70, 60];
const SCALES = [1, 0.8, 0.6];
const VARIANTS = [
  { width: 600, maxBytes: 90 * 1024 },
  { width: 1200, maxBytes: 220 * 1024 },
];
const LOGO = { width: 256, maxBytes: 20 * 1024 };

const root = fileURLToPath(new URL('..', import.meta.url));
const seedDir = join(root, 'seed', 'gallery');
const publicDir = join(root, 'frontend', 'public');

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  sourceUrl(response.url); // A redirect must not leave the allowed host.
  if (Number(response.headers.get('content-length')) > MAX_DOWNLOAD_BYTES) throw new Error('larger than 10 MB');

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > MAX_DOWNLOAD_BYTES) throw new Error('larger than 10 MB');
  if (!imageType(bytes)) throw new Error('not a JPEG, PNG or WebP image');
  return bytes;
}

/** Applies the EXIF rotation. `sharp` drops all metadata, including GPS, unless told otherwise. */
async function toWebp(bytes, { width, maxBytes }) {
  // Lower quality first, then a smaller size: below 60, pencil texture turns to mush.
  for (const scale of SCALES) {
    for (const quality of QUALITIES) {
      const { data, info } = await sharp(bytes)
        .autoOrient()
        .resize({ width: Math.round(width * scale), withoutEnlargement: true })
        .webp({ quality })
        .toBuffer({ resolveWithObject: true });
      if (data.length <= maxBytes) return { data, width: info.width, height: info.height };
    }
  }
  throw new Error(`does not fit ${maxBytes} bytes at ${width}px`);
}

/** The logo is black on transparent, so icons get a light background to stay visible on dark browser tabs. */
const toIcon = (bytes, size) =>
  sharp(bytes)
    .trim()
    .resize(size, size, { fit: 'contain', background: '#FAFAFA' })
    .flatten({ background: '#FAFAFA' })
    .png({ palette: true })
    .toBuffer();

async function convertPhoto(url, name) {
  const bytes = await download(url);
  const { width = 0, height = 0 } = await sharp(bytes).metadata();
  if (Math.min(width, height) < MIN_SHORT_EDGE) throw new Error(`too small (${width}x${height})`);

  const files = await Promise.all(VARIANTS.map((variant) => toWebp(bytes, variant)));
  const names = VARIANTS.map(({ width }) => `${name}-${width}.webp`);
  const [small, large] = files;
  return {
    writes: files.map((file, index) => [join(seedDir, names[index]), file.data]),
    image: { smallWidth: small.width, width: large.width, height: large.height },
    names,
  };
}

/** Runs the jobs a few at a time and collects every failure. */
async function runAll(jobs) {
  const results = new Array(jobs.length);
  const failures = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const index = next++;
      try {
        results[index] = await jobs[index].run();
      } catch (error) {
        failures.push(`${jobs[index].name}: ${error.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return { results, failures };
}

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/seed-gallery-from-csv.mjs <images.csv>');
  process.exit(1);
}

const { pairs, logo } = parseImagesCsv(readFileSync(file, 'utf8'));
const jobs = pairs.flatMap((pair) =>
  ['original', 'drawing'].map((kind) => {
    const name = `${String(pair.example).padStart(2, '0')}-${kind}`;
    return { name, run: () => convertPhoto(pair[kind], name) };
  }),
);
jobs.push({
  name: 'logo',
  run: async () => {
    const bytes = await download(logo);
    return {
      writes: [
        [join(publicDir, 'logo.webp'), (await toWebp(bytes, LOGO)).data],
        [join(publicDir, 'favicon.png'), await toIcon(bytes, 64)],
        [join(publicDir, 'apple-touch-icon.png'), await toIcon(bytes, 180)],
      ],
    };
  },
});

const { results, failures } = await runAll(jobs);
if (failures.length > 0) {
  console.error(`Nothing was written. Failed images:\n${failures.join('\n')}`);
  process.exit(1);
}

mkdirSync(seedDir, { recursive: true });
for (const [path, data] of results.flatMap((result) => result.writes)) {
  writeFileSync(path, data);
  console.log(`${path}  ${(data.length / 1024).toFixed(1)} KB`);
}

// Ids, keys, descriptions and order of known pairs are kept; only the sizes can change.
const manifestPath = join(seedDir, 'manifest.json');
const known = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : [];
const newKey = () => `public-gallery/${crypto.randomUUID()}.webp`;
const toImage = ({ image, names }, previous) => ({
  ...image,
  small: { file: names[0], key: previous?.small.key ?? newKey() },
  large: { file: names[1], key: previous?.large.key ?? newKey() },
});
const imported = pairs.map(({ example }, index) => {
  const previous = known.find((pair) => pair.example === example);
  return {
    example,
    id: previous?.id ?? crypto.randomUUID(),
    originalAlt: previous?.originalAlt ?? '',
    drawingAlt: previous?.drawingAlt ?? '',
    original: toImage(results[index * 2], previous?.original),
    drawing: toImage(results[index * 2 + 1], previous?.drawing),
  };
});
const position = ({ example }) => {
  const index = known.findIndex((pair) => pair.example === example);
  return index < 0 ? known.length : index;
};
imported.sort((a, b) => position(a) - position(b));
writeFileSync(manifestPath, `${JSON.stringify(imported, null, 2)}\n`);
console.log(`Imported ${pairs.length} pairs. Describe new ones in seed/gallery/manifest.json.`);
