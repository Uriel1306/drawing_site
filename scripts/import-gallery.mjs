// Puts the studio's first gallery pairs, from seed/gallery/, into D1 and R2.
//
// Usage: npm run gallery:import              local data
//        npm run gallery:import -- --remote  the deployed site
//
// Does nothing when the gallery already has pairs, so it never duplicates them or brings deleted ones back.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyDir } from './lib/empty-dir.mjs';
import { seedFiles, seedSql } from './lib/gallery-seed.mjs';

const BUCKET = 'shira-storage';
const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--remote')) {
  console.error('Usage: npm run gallery:import -- [--remote]');
  process.exit(1);
}
const target = args.includes('--remote') ? '--remote' : '--local';

const root = fileURLToPath(new URL('..', import.meta.url));
const seedDir = join(root, 'seed', 'gallery');

/** Runs Wrangler in backend/, where all local data lives, and returns its output. */
function wrangler(...parameters) {
  const cli = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const { status, stdout, stderr } = spawnSync(process.execPath, [cli, ...parameters, target], {
    cwd: join(root, 'backend'),
    encoding: 'utf8',
  });
  if (status !== 0) {
    console.error(`${stdout}\n${stderr}`);
    console.error('The import stopped. It is safe to run again. If the table is missing, run: npm run db:migrate:local');
    process.exit(1);
  }
  return stdout;
}

const pairs = JSON.parse(readFileSync(join(seedDir, 'manifest.json'), 'utf8'));
const files = seedFiles(pairs);
const sql = seedSql(pairs, Math.floor(Date.now() / 1000));
const absent = files.filter(({ file }) => !existsSync(join(seedDir, file)));
if (absent.length > 0) {
  console.error(`Missing from seed/gallery: ${absent.map(({ file }) => file).join(', ')}`);
  process.exit(1);
}

const answer = wrangler('d1', 'execute', 'DB', '--json', '--command', 'SELECT COUNT(*) AS pairs FROM gallery_items');
const [{ results }] = JSON.parse(answer.slice(answer.indexOf('[')));
if (results[0].pairs > 0) {
  console.log(`The gallery already has ${results[0].pairs} pairs. Nothing was changed.`);
  process.exit(0);
}

const work = mkdtempSync(join(tmpdir(), 'shira-gallery-'));
try {
  // Files first: until the rows exist, nothing refers to them.
  const list = join(work, 'files.json');
  writeFileSync(list, JSON.stringify(files.map(({ file, key }) => ({ key, file: join(seedDir, file) }))));
  wrangler('r2', 'bulk', 'put', BUCKET, '--filename', list, '--content-type', 'image/webp', '--force');
  const script = join(work, 'pairs.sql');
  writeFileSync(script, sql);
  wrangler('d1', 'execute', 'DB', '--yes', '--file', script);
} finally {
  emptyDir(work);
  rmdirSync(work);
}
console.log(`Imported ${pairs.length} pairs (${files.length} files).`);
