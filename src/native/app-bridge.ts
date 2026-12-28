// Phone app (Capacitor) glue. Everything here is a no-op in the browser.
//
// The tools save their results with "download" links (an <a download> pointing at a blob: or
// data: URL). Android's WebView ignores those, so in the app we catch them and hand the file to
// the native FileSaver plugin, which opens Android's "Save to" screen. An iPhone version can
// register a FileSaver plugin with the same `save` method and reuse this file unchanged.
import { App } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';

interface FileSaverPlugin {
  save(options: { data: string; filename: string; mimeType: string }): Promise<{ saved: boolean; uri?: string }>;
}

const FileSaver = registerPlugin<FileSaverPlugin>('FileSaver');

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

// blob: URL -> the Blob behind it. Tools often revoke the URL right after clicking, before we
// could read it, so we keep the Blob itself for a little while.
const blobsByUrl = new Map<string, Blob>();
const KEEP_REVOKED_MS = 60_000;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file'));
    reader.readAsDataURL(blob);
  });
}

async function blobForHref(href: string): Promise<Blob> {
  const known = blobsByUrl.get(href);
  if (known) return known;
  const response = await fetch(href);
  if (!response.ok) throw new Error(`Could not read ${href}`);
  return response.blob();
}

function filenameFor(anchor: HTMLAnchorElement, blob: Blob): string {
  const named = anchor.getAttribute('download')?.trim();
  if (named) return named;
  const fromPath = anchor.pathname.split('/').pop();
  if (fromPath && fromPath.includes('.') && !anchor.href.startsWith('blob:')) return decodeURIComponent(fromPath);
  const ext = blob.type.split('/')[1]?.split(/[+;]/)[0];
  return ext ? `fizzbox-file.${ext}` : 'fizzbox-file';
}

export async function saveFileNatively(blob: Blob, filename: string): Promise<boolean> {
  const data = await blobToBase64(blob);
  const result = await FileSaver.save({ data, filename, mimeType: blob.type || 'application/octet-stream' });
  return result.saved;
}

async function saveFromAnchor(anchor: HTMLAnchorElement): Promise<void> {
  try {
    const blob = await blobForHref(anchor.href);
    await saveFileNatively(blob, filenameFor(anchor, blob));
  } catch (error) {
    console.error('[fizzbox] Could not save the file', error);
    window.alert('Sorry, fizzbox. could not save that file. Please try again.');
  }
}

function isFileDownload(anchor: HTMLAnchorElement): boolean {
  if (!anchor.hasAttribute('download')) return false;
  const href = anchor.getAttribute('href');
  return Boolean(href) && !href!.startsWith('#') && !href!.startsWith('javascript:');
}

function isHome(): boolean {
  const hash = window.location.hash;
  return hash === '' || hash === '#' || hash === '#/';
}

// Android back button: close an open dialog or the menu first, then go back a page,
// and leave the app from the home page.
export function handleBackButton(exitApp: () => void): void {
  const openDialog = document.querySelector('dialog[open]');
  if (openDialog) {
    openDialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    return;
  }
  if (document.querySelector('[data-fz-drawer]')) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return;
  }
  if (isHome()) {
    exitApp();
    return;
  }
  const before = window.location.href;
  window.history.back();
  // Nothing to go back to (the app was opened straight onto a page): go home instead.
  setTimeout(() => {
    if (window.location.href === before) window.location.hash = '#/';
  }, 300);
}

let installed = false;

export function installNativeBridge(): void {
  if (installed || !isNativeApp()) return;
  installed = true;

  document.documentElement.classList.add('fz-native');

  void App.addListener('backButton', () => handleBackButton(() => void App.exitApp()));

  const createObjectURL = URL.createObjectURL.bind(URL);
  const revokeObjectURL = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (object: Blob | MediaSource) => {
    const url = createObjectURL(object);
    if (object instanceof Blob) blobsByUrl.set(url, object);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    revokeObjectURL(url);
    if (blobsByUrl.has(url)) setTimeout(() => blobsByUrl.delete(url), KEEP_REVOKED_MS);
  };

  // Downloads started from code: anchor.click()
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function patchedClick(this: HTMLAnchorElement) {
    if (isFileDownload(this)) {
      void saveFromAnchor(this);
      return;
    }
    click.call(this);
  };

  // Downloads started by a tap on a real link
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target instanceof Element ? event.target.closest('a') : null;
      if (target instanceof HTMLAnchorElement && isFileDownload(target)) {
        event.preventDefault();
        event.stopPropagation();
        void saveFromAnchor(target);
      }
    },
    true
  );
}
