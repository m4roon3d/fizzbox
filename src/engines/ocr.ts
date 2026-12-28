// Text recognition (OCR) with Tesseract, fully on this device. The engine and language files are
// staged into engines/tesseract/ by scripts/stage-engines.mjs, so nothing is fetched from elsewhere.
import type { Worker as TesseractWorker } from 'tesseract.js';
import { PDFDocument } from 'pdf-lib';
import { engineUrl } from './engine-assets';

export const OCR_LANGS: Array<{ code: string; label: string }> = [
  { code: 'eng', label: 'English' },
  { code: 'hin', label: 'Hindi (Devanagari)' },
  { code: 'kan', label: 'Kannada' },
  { code: 'tam', label: 'Tamil' },
  { code: 'tel', label: 'Telugu' }
];

export interface OcrProgress {
  status: string;
  progress: number; // 0..1 within the current step
}

let current: { key: string; worker: Promise<TesseractWorker> } | null = null;
let progressSink: ((p: OcrProgress) => void) | null = null;

async function getWorker(langs: string[]): Promise<TesseractWorker> {
  const key = langs.join('+');
  if (current?.key === key) return current.worker;
  if (current) {
    const old = current.worker;
    current = null;
    void old.then((w) => w.terminate()).catch(() => undefined);
  }
  const { createWorker } = await import('tesseract.js');
  const worker = createWorker(langs, 1, {
    workerPath: engineUrl('tesseract/worker.min.js'),
    corePath: engineUrl('tesseract'),
    langPath: engineUrl('tesseract/lang'),
    gzip: true,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => progressSink?.({ status: m.status, progress: m.progress })
  });
  current = { key, worker };
  worker.catch(() => {
    if (current?.key === key) current = null;
  });
  return worker;
}

export type OcrImage = HTMLCanvasElement | Blob | ImageData;

export interface OcrPageResult {
  text: string;
  confidence: number;
  pdf?: Uint8Array;
}

export async function recognize(image: OcrImage, langs: string[], opts: { pdf?: boolean; onProgress?: (p: OcrProgress) => void } = {}): Promise<OcrPageResult> {
  progressSink = opts.onProgress ?? null;
  const worker = await getWorker(langs.length ? langs : ['eng']);
  const input = image instanceof ImageData ? imageDataToCanvas(image) : image;
  const { data } = await worker.recognize(input as never, { pdfTitle: 'fizzbox. OCR' } as never, { text: true, pdf: Boolean(opts.pdf) } as never);
  const d = data as unknown as { text: string; confidence: number; pdf?: number[] | null };
  return { text: d.text ?? '', confidence: d.confidence ?? 0, pdf: d.pdf ? new Uint8Array(d.pdf) : undefined };
}

function imageDataToCanvas(img: ImageData): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d')!.putImageData(img, 0, 0);
  return c;
}

/** Joins one-page searchable PDFs (one per scanned page) into one file. */
export async function mergePdfs(parts: Uint8Array[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  out.setProducer('fizzbox.');
  for (const part of parts) {
    const doc = await PDFDocument.load(part);
    const pages = await out.copyPages(doc, doc.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return out.save();
}

export async function stopOcr(): Promise<void> {
  if (!current) return;
  const w = current.worker;
  current = null;
  await (await w).terminate();
}

/** Tidies OCR text: joins lines broken mid-sentence, keeps blank lines between paragraphs. */
export function tidyOcrText(text: string): string {
  return text
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map((para) => para.replace(/-\n(?=\p{Ll})/gu, '').replace(/\n(?!\n)/g, ' ').replace(/[ \t]{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}
