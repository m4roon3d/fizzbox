// Where the large engines and AI models live. Engines are copied into the build by
// scripts/stage-engines.mjs; models are published with the site by scripts/stage-models.mjs.
import { resolveAssetUrl } from '../utils/assets';

/** The published site. The Android app downloads AI models from here the first time they are needed. */
export const PUBLIC_SITE = 'https://m4roon3d.github.io/fizzbox/';

export function absoluteUrl(relative: string): string {
  const href = typeof location !== 'undefined' ? location.href : PUBLIC_SITE;
  return new URL(relative, href).toString();
}

export function engineUrl(file: string): string {
  return absoluteUrl(resolveAssetUrl(`engines/${file.replace(/^\/+/, '')}`));
}

function isCapacitorApp(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  try {
    return Boolean(cap?.isNativePlatform?.());
  } catch {
    return false;
  }
}

/** Base URL that holds models/<org>/<name>/... */
export function modelBaseUrl(): string {
  if (isCapacitorApp()) return `${PUBLIC_SITE}models/`;
  return absoluteUrl(resolveAssetUrl('models/'));
}

export interface ModelInfo {
  id: string;
  label: string;
  approxMb: number;
  licence: string;
}

export const BG_MODEL: ModelInfo = {
  id: 'onnx-community/ormbg-ONNX',
  label: 'Open Remove Background (ormbg)',
  approxMb: 44,
  licence: 'Apache-2.0'
};

export const WHISPER_MODEL: ModelInfo = {
  id: 'onnx-community/whisper-base',
  label: 'Whisper base',
  approxMb: 80,
  licence: 'MIT'
};

/** True when a model's files are already in this device's model cache (no download needed). */
export async function isModelCached(model: ModelInfo): Promise<boolean> {
  try {
    if (typeof caches === 'undefined') return false;
    const cache = await caches.open('transformers-cache');
    const keys = await cache.keys();
    return keys.some((req) => req.url.includes(model.id) && req.url.endsWith('.onnx'));
  } catch {
    return false;
  }
}

export async function forgetModel(model: ModelInfo): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  const cache = await caches.open('transformers-cache');
  let removed = 0;
  for (const req of await cache.keys()) {
    if (req.url.includes(model.id)) {
      await cache.delete(req);
      removed++;
    }
  }
  return removed;
}
