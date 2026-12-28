// Finishes the web build: offline service worker, GitHub Pages files and a 404 fallback.
// fizzbox. uses hash routing (#/tools/...), so one index.html serves every page from any folder.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, '..', 'dist-web');
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[build-pwa] dist-web/index.html is missing. Run vite build first.');
  process.exit(1);
}

fs.copyFileSync(path.join(distDir, 'index.html'), path.join(distDir, '404.html'));
fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf8');

const precache = ['./', './index.html', './manifest.webmanifest', './icon.svg', './favicon.ico', './playground.html'];
for (const f of ['192.png', '512.png', 'maskable-192.png', 'maskable-512.png', 'apple-touch-icon.png']) {
  if (fs.existsSync(path.join(distDir, 'icons', f))) precache.push(`./icons/${f}`);
}
const assetsDir = path.join(distDir, 'assets');
const hash = crypto.createHash('sha256');
for (const f of fs.readdirSync(assetsDir).sort()) {
  precache.push(`./assets/${f}`);
  hash.update(f);
}
const version = hash.digest('hex').slice(0, 12);

const sw = `// fizzbox. offline service worker (build ${version})
const CACHE = 'fizzbox-${version}';
const PRECACHE = ${JSON.stringify(precache)};
const SCOPE_PATH = new URL('./', self.registration.scope).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fizzbox-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function relPath(url) {
  return url.pathname.startsWith(SCOPE_PATH) ? url.pathname.slice(SCOPE_PATH.length) : url.pathname;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const rel = relPath(url);

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(async () => (await caches.match('./index.html')) || Response.error())
    );
    return;
  }

  const isStatic = /^(assets|pdfjs|tex|icons)\\//.test(rel) || /\\.(png|svg|ico|webmanifest|html|wasm|mjs|js|css|woff2?)$/.test(rel);
  if (!isStatic) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
`;
fs.writeFileSync(path.join(distDir, 'sw.js'), sw, 'utf8');
console.log(`[build-pwa] sw.js (${precache.length} files precached, build ${version}), 404.html, .nojekyll`);
