// Creates what a fresh clone lacks so `wrangler dev` can start, and adds settings introduced since.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { missingEnvLines } from './lib/env-file.mjs';

// fileURLToPath, not URL.pathname: the latter percent-encodes non-ASCII folder names.
const root = fileURLToPath(new URL('..', import.meta.url));

mkdirSync(join(root, 'frontend', 'dist'), { recursive: true });

const target = join(root, 'backend', '.dev.vars');
const example = readFileSync(join(root, 'backend', '.dev.vars.example'), 'utf8');

if (!existsSync(target)) {
  writeFileSync(target, example);
  console.log('Created backend/.dev.vars from the example file.');
} else {
  const current = readFileSync(target, 'utf8');
  const missing = missingEnvLines(example, current);
  if (missing.length > 0) {
    // Existing lines are never touched.
    appendFileSync(target, `${current.endsWith('\n') ? '' : '\n'}${missing.join('\n')}\n`);
    console.log(`Added to backend/.dev.vars: ${missing.map((line) => line.split('=')[0]).join(', ')}`);
  }
}
