// Files that reach fizzbox. from outside: Android's Share menu (src/native/share-target.ts) or,
// for the installed web app, the Web Share Target in manifest.webmanifest, which the service worker
// keeps in the "fz-shared" cache until the page picks it up here.

export interface SharedDelivery {
  files: File[];
  text?: string;
  error?: 'too_large' | 'unreadable';
}

const EVENT = 'fizzbox:shared';
let queued: SharedDelivery | null = null;
let listening = false;

export function dispatchShared(d: SharedDelivery): void {
  if (!listening) {
    queued = d;
    return;
  }
  window.dispatchEvent(new CustomEvent<SharedDelivery>(EVENT, { detail: d }));
}

/** Subscribes to shared files; anything that arrived before the app was ready is delivered at once. */
export function onShared(cb: (d: SharedDelivery) => void): () => void {
  const handler = (e: Event) => cb((e as CustomEvent<SharedDelivery>).detail);
  window.addEventListener(EVENT, handler);
  listening = true;
  if (queued) {
    const d = queued;
    queued = null;
    setTimeout(() => cb(d), 0);
  }
  return () => {
    window.removeEventListener(EVENT, handler);
    listening = false;
  };
}

export const WEB_SHARE_CACHE = 'fz-shared';

/** Picks up files the service worker received through the Web Share Target, then clears them. */
export async function collectWebShare(): Promise<void> {
  if (typeof caches === 'undefined' || !/[?&]shared=1/.test(location.search)) return;
  try {
    const cache = await caches.open(WEB_SHARE_CACHE);
    const keys = await cache.keys();
    const files: File[] = [];
    let text: string | undefined;
    for (const req of keys) {
      const res = await cache.match(req);
      if (!res) continue;
      const name = decodeURIComponent(res.headers.get('x-fz-name') || 'shared-file');
      if (req.url.includes('/text')) text = await res.text();
      else files.push(new File([await res.blob()], name, { type: res.headers.get('content-type') || '' }));
      await cache.delete(req);
    }
    history.replaceState(null, '', location.pathname + location.hash);
    if (files.length || text) dispatchShared({ files, text });
  } catch {
    // Nothing shared, or storage is blocked.
  }
}
