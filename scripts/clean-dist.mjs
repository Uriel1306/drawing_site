// Empties frontend/dist before a build. Otherwise files of earlier builds, such as pictures that were removed
// from the site, would be deployed again. See scripts/lib/empty-dir.mjs for why Vite cannot do it here.
import { fileURLToPath } from 'node:url';
import { emptyDir } from './lib/empty-dir.mjs';

emptyDir(fileURLToPath(new URL('../frontend/dist', import.meta.url)));
