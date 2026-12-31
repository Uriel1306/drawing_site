import { existsSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Deletes everything inside `dir`, one entry at a time. On Windows, `rmSync` with `recursive` silently does nothing
 * when the path has non-ASCII characters (seen with Node 24.12), which also stops Vite from emptying its output folder.
 * @param {string} dir
 */
export function emptyDir(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      emptyDir(path);
      rmdirSync(path);
    } else {
      unlinkSync(path);
    }
  }
}
