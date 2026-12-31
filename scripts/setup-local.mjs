// Creates what a fresh clone lacks so `wrangler dev` can start.
import { constants, copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// fileURLToPath, not URL.pathname: the latter percent-encodes non-ASCII folder names.
const root = fileURLToPath(new URL('..', import.meta.url));

mkdirSync(join(root, 'frontend', 'dist'), { recursive: true });

try {
  copyFileSync(
    join(root, 'backend', '.dev.vars.example'),
    join(root, 'backend', '.dev.vars'),
    constants.COPYFILE_EXCL,
  );
  console.log('Created backend/.dev.vars from the example file.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
