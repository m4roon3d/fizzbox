// Finishes the web build: offline service worker, GitHub Pages files and a 404 fallback.
// Lookups use ignoreVary: a precached file must still be found when a script or worker asks for it
// with different request headers (servers that send "Vary: Origin" would otherwise miss).
// fizzbox. uses hash routing (#/tools/...), so one index.html serves every page from any folder.
import { execFileSync } from 'node:child_process';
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

// The big engines (DuckDB, Tesseract, ONNX Runtime) get a cache of their own that survives app
// updates, so nobody downloads them again unless the engines themselves change.
const enginesDir = path.join(distDir, 'engines');
const engineHash = crypto.createHash('sha256');
const walkEngines = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkEngines(full);
    else engineHash.update(`${path.relative(enginesDir, full)}:${fs.statSync(full).size}`);
  }
};
walkEngines(enginesDir);
const engineVersion = engineHash.digest('hex').slice(0, 12);

const sw = `// fizzbox. offline service worker (build ${version})
const CACHE = 'fizzbox-${version}';
const ENGINE_CACHE = 'fz-engines-${engineVersion}';
const SHARE_CACHE = 'fz-shared';
const PRECACHE = ${JSON.stringify(precache)};
const SCOPE_PATH = new URL('./', self.registration.scope).pathname;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => (k.startsWith('fizzbox-') && k !== CACHE) || (k.startsWith('fz-engines-') && k !== ENGINE_CACHE))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function relPath(url) {
  return url.pathname.startsWith(SCOPE_PATH) ? url.pathname.slice(SCOPE_PATH.length) : url.pathname;
}

// Web Share Target (manifest.webmanifest): keep what was shared, then open the app to pick it up.
async function receiveShare(req) {
  try {
    const form = await req.formData();
    const cache = await caches.open(SHARE_CACHE);
    for (const old of await cache.keys()) await cache.delete(old);
    let i = 0;
    for (const file of form.getAll('files')) {
      if (typeof file === 'string') continue;
      i += 1;
      await cache.put(
        new Request(new URL('__shared/file-' + i, self.registration.scope).href),
        new Response(file, { headers: { 'content-type': file.type || 'application/octet-stream', 'x-fz-name': encodeURIComponent(file.name || 'shared-file') } })
      );
    }
    const text = [form.get('title'), form.get('text'), form.get('url')].filter((v) => typeof v === 'string' && v.trim()).join(String.fromCharCode(10));
    if (text && i === 0) {
      await cache.put(new Request(new URL('__shared/text', self.registration.scope).href), new Response(text, { headers: { 'content-type': 'text/plain' } }));
    }
  } catch (err) {
    // Fall through to opening the app.
  }
  return Response.redirect(new URL('./?shared=1#/', self.registration.scope).href, 303);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const rel = relPath(url);
  if (req.method === 'POST' && rel === 'share-target') {
    event.respondWith(receiveShare(req));
    return;
  }
  if (req.method !== 'GET') return;

  if (rel.startsWith('engines/')) {
    event.respondWith(
      caches.open(ENGINE_CACHE).then((cache) =>
        cache.match(req, { ignoreVary: true }).then(
          (cached) =>
            cached ||
            fetch(req).then((res) => {
              if (res && res.ok) cache.put(req, res.clone());
              return res;
            })
        )
      )
    );
    return;
  }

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
        .catch(async () => (await caches.match('./index.html', { ignoreVary: true })) || Response.error())
    );
    return;
  }

  const isStatic = /^(assets|pdfjs|tex|icons)\\//.test(rel) || /\\.(png|svg|ico|webmanifest|html|wasm|mjs|js|css|woff2?)$/.test(rel);
  if (!isStatic) return;
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then((cached) => {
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
// A syntax error here would silently stop the site working offline, so check the script.
execFileSync(process.execPath, ['--check', path.join(distDir, 'sw.js')], { stdio: 'inherit' });
console.log(`[build-pwa] sw.js (${precache.length} files precached, build ${version}, engines ${engineVersion}), 404.html, .nojekyll`);
