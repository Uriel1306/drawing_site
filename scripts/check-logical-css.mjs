// Fails on left/right CSS in the frontend; the site is RTL and uses logical properties only (SPEC §6).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPhysicalCss } from './lib/logical-css.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const frontend = join(root, 'frontend');

const files = readdirSync(join(frontend, 'src'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.(?:tsx?|css)$/.test(entry.name))
  .map((entry) => join(entry.parentPath, entry.name));
files.push(join(frontend, 'index.html'));

const failures = files.flatMap((file) =>
  findPhysicalCss(readFileSync(file, 'utf8')).map(
    ({ line, text }) => `${relative(root, file).split(sep).join('/')}:${line}  ${text}`,
  ),
);

if (failures.length > 0) {
  console.error(`Logical CSS check failed (use ms-/me-/ps-/pe-/start-/end-):\n${failures.join('\n')}`);
  process.exit(1);
}

console.log(`Logical CSS check passed (${files.length} files).`);
