// Downloads the on-device AI models into the site, so fizzbox. serves them itself (no third-party
// requests from your browser). Used by the GitHub Pages deploy; the Android app fetches them from the
// published site the first time a tool needs them, then keeps them on the phone.
//
//   node scripts/stage-models.mjs [outDir]   (default: public/models)
//
// Models:
// - onnx-community/ormbg-ONNX     Open Remove Background (Apache-2.0), 8-bit (about 44 MB) for "Smart Background Remover"
// - onnx-community/whisper-base   OpenAI Whisper base (MIT), 8-bit (about 77 MB) for "Speech to Text"
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(root, process.argv[2] || 'public/models');
const HOST = 'https://huggingface.co';

export const MODELS = [
  {
    repo: 'onnx-community/ormbg-ONNX',
    files: ['config.json', 'preprocessor_config.json', 'onnx/model_quantized.onnx']
  },
  {
    repo: 'onnx-community/whisper-base',
    files: [
      'config.json',
      'generation_config.json',
      'preprocessor_config.json',
      'tokenizer.json',
      'tokenizer_config.json',
      'onnx/encoder_model_quantized.onnx',
      'onnx/decoder_model_merged_quantized.onnx'
    ]
  }
];

async function download(url, dest) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      return buf.length;
    } catch (err) {
      if (attempt === 3) throw new Error(`Could not download ${url}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
  return 0;
}

let total = 0;
for (const model of MODELS) {
  for (const file of model.files) {
    const dest = path.join(outDir, model.repo, file);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
      total += fs.statSync(dest).size;
      continue;
    }
    const size = await download(`${HOST}/${model.repo}/resolve/main/${file}`, dest);
    if (file.endsWith('.onnx') && size < 1_000_000) throw new Error(`${model.repo}/${file} looks too small (${size} bytes)`);
    total += size;
    console.log(`[stage-models] ${model.repo}/${file} ${(size / 1048576).toFixed(1)} MB`);
  }
}
console.log(`[stage-models] ${(total / 1048576).toFixed(1)} MB in ${path.relative(root, outDir)}/`);
