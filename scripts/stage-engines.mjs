// Copies the large in-browser engines that the newer tools load on first use into public/engines/.
// They live outside assets/, so the offline service worker caches each one only when a tool first
// needs it, instead of making every visitor download them up front. The Android app packs them all.
//
// - duckdb/     DuckDB (MIT) for "SQL on files". Core only: no extension is ever fetched.
// - tesseract/  Tesseract OCR (Apache-2.0) and its language data (tessdata, Apache-2.0) for "Text from scans".
// - ort/        ONNX Runtime Web (MIT) for the on-device AI tools (background remover, speech to text).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const nm = path.join(root, 'node_modules');
const out = path.join(root, 'public', 'engines');

export const OCR_LANGUAGES = ['eng', 'hin', 'kan', 'tam', 'tel'];

const copies = [
  ['@duckdb/duckdb-wasm/dist/duckdb-eh.wasm', 'duckdb/duckdb-eh.wasm'],
  ['@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js', 'duckdb/duckdb-browser-eh.worker.js'],
  ['tesseract.js/dist/worker.min.js', 'tesseract/worker.min.js'],
  ['tesseract.js/LICENSE.md', 'tesseract/LICENSE.md'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract/tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract/tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['tesseract.js-core/LICENSE', 'tesseract/LICENSE-core'],
  ...OCR_LANGUAGES.map((l) => [`@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`, `tesseract/lang/${l}.traineddata.gz`]),
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'ort/ort-wasm-simd-threaded.mjs'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'ort/ort-wasm-simd-threaded.wasm']
];

fs.rmSync(out, { recursive: true, force: true });
let bytes = 0;
for (const [from, to] of copies) {
  const src = path.join(nm, from);
  if (!fs.existsSync(src)) {
    console.error(`[stage-engines] Missing ${from}. Run npm ci first.`);
    process.exit(1);
  }
  const dest = path.join(out, to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  bytes += fs.statSync(dest).size;
}
fs.writeFileSync(
  path.join(out, 'README.txt'),
  'Engines used by fizzbox. tools, copied from npm packages at build time:\n' +
    '- DuckDB WebAssembly (MIT licence)\n- tesseract.js and tesseract.js-core (Apache-2.0), tessdata language files (Apache-2.0)\n' +
    '- ONNX Runtime Web (MIT licence)\n'
);
console.log(`[stage-engines] ${copies.length} files, ${(bytes / 1048576).toFixed(1)} MB in public/engines/`);
