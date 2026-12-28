// Main-thread side of the AI worker: one shared worker, jobs matched by id, progress reported per file.
import { engineUrl, modelBaseUrl } from './engine-assets';

export interface DownloadProgress {
  loaded: number;
  total: number;
  file?: string;
}

type Pending = {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  onProgress?: (p: DownloadProgress) => void;
  files: Map<string, { loaded: number; total: number }>;
};

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
let ready: Promise<unknown> | null = null;

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent) => {
    const msg = e.data as { id: number; type: string; [k: string]: unknown };
    const job = pending.get(msg.id);
    if (!job) return;
    if (msg.type === 'progress') {
      if (msg.file) job.files.set(String(msg.file), { loaded: Number(msg.loaded) || 0, total: Number(msg.total) || 0 });
      let loaded = 0;
      let total = 0;
      for (const f of job.files.values()) {
        loaded += f.loaded;
        total += f.total;
      }
      job.onProgress?.({ loaded, total, file: msg.file as string | undefined });
      return;
    }
    pending.delete(msg.id);
    if (msg.type === 'done') job.resolve(msg.result);
    else job.reject(new Error(String(msg.message || 'The on-device model stopped with an error')));
  };
  worker.onerror = (e) => {
    for (const [id, job] of pending) {
      job.reject(new Error(e.message || 'The on-device model could not start'));
      pending.delete(id);
    }
    worker = null;
    ready = null;
  };
  return worker;
}

function send<T>(payload: Record<string, unknown>, onProgress?: (p: DownloadProgress) => void, transfer: Transferable[] = []): Promise<T> {
  const w = getWorker();
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, onProgress, files: new Map() });
    w.postMessage({ ...payload, id }, transfer);
  });
}

async function ensureReady(): Promise<void> {
  if (!ready) {
    ready = send({ type: 'init', engineBase: engineUrl(''), modelBase: modelBaseUrl() });
  }
  await ready;
}

export async function removeBackgroundAi(image: Blob, onProgress?: (p: DownloadProgress) => void): Promise<ImageData> {
  await ensureReady();
  const res = await send<{ width: number; height: number; data: Uint8ClampedArray }>({ type: 'remove-bg', image }, onProgress);
  return new ImageData(new Uint8ClampedArray(res.data), res.width, res.height);
}

export interface TranscriptChunk {
  text: string;
  timestamp: [number, number | null];
}

export async function transcribeAudio(
  audio: Float32Array,
  options: { language?: string; task?: 'transcribe' | 'translate'; timestamps: boolean },
  onProgress?: (p: DownloadProgress) => void
): Promise<{ text: string; chunks?: TranscriptChunk[] }> {
  await ensureReady();
  return send({ type: 'transcribe', audio, ...options }, onProgress, [audio.buffer]);
}

/** Decodes any audio or video file the browser can play into 16 kHz mono samples for Whisper. */
export async function decodeTo16kMono(file: Blob): Promise<{ samples: Float32Array; seconds: number }> {
  const buf = await file.arrayBuffer();
  const AC = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
  const ctx = new AC();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(buf);
  } finally {
    void ctx.close();
  }
  const targetRate = 16000;
  const length = Math.ceil(decoded.duration * targetRate);
  const offline = new OfflineAudioContext(1, Math.max(1, length), targetRate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const rendered = await offline.startRendering();
  return { samples: rendered.getChannelData(0).slice(), seconds: decoded.duration };
}
