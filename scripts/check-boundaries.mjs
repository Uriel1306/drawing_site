// Fails on imports that cross package boundaries (docs/ARCHITECTURE.md §7).
// DOM and Workers *globals* are already rejected by each tsconfig; this covers imports.
import { readdirSync, readFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.wrangler', 'public']);
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/;
const GENERATED_FILE = 'worker-configuration.d.ts';
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

/** True when `name` is one of the packages, or a subpath of one. */
const isAny = (name, packages) => packages.some((p) => name === p || name.startsWith(`${p}/`));

const rules = {
  frontend: (name) =>
    (isAny(name, ['@shira/backend', 'hono', 'wrangler', 'miniflare']) ||
      name.startsWith('@cloudflare/') ||
      name.startsWith('cloudflare:')) &&
    'backend or Worker/D1/R2 module',

  backend: (name) =>
    (isAny(name, ['@shira/frontend', 'react', 'react-dom']) && 'frontend or React module') ||
    (name.startsWith('@mediapipe/') && 'browser vision module') ||
    (isBuiltin(name) && 'Node built-in') ||
    false,

  // Allowlist: shared stays pure, so anything new has to be added here on purpose.
  shared: (name, file) =>
    !isAny(name, TEST_FILE.test(file) ? ['zod', 'vitest'] : ['zod']) && 'only zod is allowed in shared',
};

/**
 * Returns the module specifiers in `source`, ignoring comments and ordinary strings.
 * A dynamic import of something other than a plain string is reported as `null`.
 */
function findSpecifiers(source) {
  const found = [];
  // Comments and strings are matched first so their contents are never read as code.
  const token =
    /\/\/\/\s*<reference\s+(?:types|lib|path)\s*=\s*["']([^"']+)["'][^\n]*|\/\/[^\n]*|\/\*[\s\S]*?\*\/|(\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)?(?:(["'])((?:\\.|(?!\3)[^\\\n])*)\3)|`(?:\\[\s\S]|[^\\`])*`|\bimport\s*\(\s*(?=[^\s"')])/g;

  for (const match of source.matchAll(token)) {
    const [text, reference, keyword, , specifier] = match;
    const line = source.slice(0, match.index).split('\n').length;
    if (reference) found.push({ name: reference, line, isReference: true });
    else if (keyword) found.push({ name: specifier, line });
    else if (/^import\s*\($/.test(text.trim())) found.push({ name: null, line });
  }
  return found;
}

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : sourceFiles(path);
    return SOURCE_FILE.test(entry.name) && entry.name !== GENERATED_FILE ? [path] : [];
  });
}

function violation(pkg, file, { name, isReference }) {
  if (name === null) return 'dynamic import() needs a plain string so it can be checked';
  if (isReference && name.toLowerCase().startsWith('dom') && pkg !== 'frontend') return 'DOM types';

  if (name.startsWith('.') || name.startsWith('/')) {
    const target = relative(join(root, pkg), resolve(file, '..', name));
    return target === '..' || target.startsWith(`..${sep}`) ? 'relative path leaves the package' : false;
  }
  return rules[pkg](name, file);
}

const failures = [];
let checked = 0;

for (const pkg of Object.keys(rules)) {
  for (const file of sourceFiles(join(root, pkg))) {
    checked += 1;
    for (const found of findSpecifiers(readFileSync(file, 'utf8'))) {
      const reason = violation(pkg, file, found);
      if (reason) {
        const path = relative(root, file).split(sep).join('/');
        failures.push(`${path}:${found.line}  ${found.name ?? 'import(...)'}  (${reason})`);
      }
    }
  }
}

if (failures.length > 0) {
  console.error(`Boundary check failed:\n${failures.join('\n')}`);
  process.exit(1);
}

console.log(`Boundary check passed (${checked} files).`);
