// Turns the web build (dist-web) into the files packed inside the phone app (dist-app).
// Run after `npm run build:web`, then `npx cap sync`.
//
// - Drops the service worker: the app already has every file on the phone, so it works offline
//   without one.
// - Drops viewport-fit=cover, so Android keeps the page clear of the status and navigation bars
//   instead of drawing under them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const from = path.join(root, 'dist-web');
const to = path.join(root, 'dist-app');

if (!fs.existsSync(path.join(from, 'index.html'))) {
  console.error('dist-web/index.html is missing. Run `npm run build:web` first.');
  process.exit(1);
}

fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true });
fs.rmSync(path.join(to, 'sw.js'), { force: true });
// AI models are downloaded from the published site the first time a tool needs them, not packed.
fs.rmSync(path.join(to, 'models'), { recursive: true, force: true });

const indexPath = path.join(to, 'index.html');
const html = fs.readFileSync(indexPath, 'utf8');
const updated = html.replace(/,\s*viewport-fit=cover/, '');
if (updated === html) {
  console.error('Could not find viewport-fit=cover in index.html; check the viewport meta tag.');
  process.exit(1);
}
fs.writeFileSync(indexPath, updated);

let bytes = 0;
let files = 0;
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else {
      files += 1;
      bytes += fs.statSync(full).size;
    }
  }
};
walk(to);
console.log(`dist-app ready: ${files} files, ${(bytes / 1048576).toFixed(1)} MB`);
