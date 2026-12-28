/// <reference lib="webworker" />
// Runs the on-device AI models off the main thread, so the page stays responsive.
// Messages in:  { id, type: 'init', engineBase, modelBase }
//               { id, type: 'remove-bg', image: Blob }
//               { id, type: 'transcribe', audio: Float32Array, language?: string, task?: 'transcribe' | 'translate', timestamps: boolean }
// Messages out: { id, type: 'progress', file, loaded, total, status } | { id, type: 'done', result } | { id, type: 'error', message }
import { env, pipeline, RawImage } from '@huggingface/transformers';

declare const self: DedicatedWorkerGlobalScope;

type Pipe = (input: unknown, options?: Record<string, unknown>) => Promise<unknown>;
const pipes = new Map<string, Promise<Pipe>>();
let configured = false;

function configure(engineBase: string, modelBase: string) {
  if (configured) return;
  configured = true;
  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  env.remoteHost = modelBase;
  env.remotePathTemplate = '{model}/';
  env.useBrowserCache = true;
  const onnx = env.backends.onnx as { wasm?: Record<string, unknown> };
  if (onnx.wasm) {
    onnx.wasm.wasmPaths = {
      mjs: `${engineBase}ort/ort-wasm-simd-threaded.mjs`,
      wasm: `${engineBase}ort/ort-wasm-simd-threaded.wasm`
    };
    onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
  }
}

function getPipe(task: string, model: string, id: number, options: Record<string, unknown>): Promise<Pipe> {
  const key = `${task}:${model}`;
  let p = pipes.get(key);
  if (!p) {
    p = pipeline(task as never, model, {
      device: 'wasm',
      ...options,
      progress_callback: (info: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (info.status === 'progress' || info.status === 'initiate' || info.status === 'done') {
          self.postMessage({ id, type: 'progress', status: info.status, file: info.file, loaded: info.loaded ?? 0, total: info.total ?? 0 });
        }
      }
    } as never) as unknown as Promise<Pipe>;
    p.catch(() => pipes.delete(key));
    pipes.set(key, p);
  }
  return p;
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data as { id: number; type: string; [k: string]: unknown };
  try {
    if (msg.type === 'init') {
      configure(msg.engineBase as string, msg.modelBase as string);
      self.postMessage({ id: msg.id, type: 'done', result: true });
      return;
    }
    if (msg.type === 'remove-bg') {
      const pipe = await getPipe('background-removal', 'onnx-community/ormbg-ONNX', msg.id, { dtype: 'q8' });
      const image = await RawImage.fromBlob(msg.image as Blob);
      const out = (await pipe(image)) as RawImage | RawImage[];
      const cut = Array.isArray(out) ? out[0] : out;
      const rgba = cut.channels === 4 ? cut : cut.rgba();
      self.postMessage(
        { id: msg.id, type: 'done', result: { width: rgba.width, height: rgba.height, data: rgba.data } },
        [(rgba.data as Uint8ClampedArray).buffer]
      );
      return;
    }
    if (msg.type === 'transcribe') {
      const pipe = await getPipe('automatic-speech-recognition', 'onnx-community/whisper-base', msg.id, {
        dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }
      });
      const options: Record<string, unknown> = {
        chunk_length_s: 30,
        stride_length_s: 5,
        return_timestamps: msg.timestamps ? true : false
      };
      if (msg.language) options.language = msg.language;
      if (msg.task) options.task = msg.task;
      const out = await pipe(msg.audio, options);
      self.postMessage({ id: msg.id, type: 'done', result: out });
      return;
    }
    throw new Error(`Unknown job ${msg.type}`);
  } catch (err) {
    self.postMessage({ id: msg.id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
