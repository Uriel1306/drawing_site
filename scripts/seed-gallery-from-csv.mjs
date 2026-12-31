// Gallery import from the studio's own CSV/Excel export. Skeleton: checks the header only.
//
// Usage: node scripts/seed-gallery-from-csv.mjs <file.csv>
//
// Required columns: title, alt_text, drawing_file
// Optional columns: original_file, size_label, show_in_gallery, show_in_carousel, sort_order
// File paths are relative to the CSV file. Nothing is uploaded or inserted yet.
import { readFileSync } from 'node:fs';

const REQUIRED = ['title', 'alt_text', 'drawing_file'];

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/seed-gallery-from-csv.mjs <file.csv>');
  process.exit(1);
}

const [firstLine = ''] = readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
const columns = firstLine.split(',').map((name) => name.trim().replace(/^"|"$/g, ''));
const missing = REQUIRED.filter((name) => !columns.includes(name));

if (missing.length > 0) {
  console.error(`Missing required columns: ${missing.join(', ')}`);
  process.exit(1);
}

console.log('Header OK. Import is not implemented yet.');
