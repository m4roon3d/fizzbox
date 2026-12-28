import fs from 'node:fs';
import { pipeline, env } from '@huggingface/transformers';
env.allowLocalModels = false;
function readWav(path) {
  const b = fs.readFileSync(path);
  let off = 12, fmt, data;
  while (off < b.length) {
    const id = b.toString('ascii', off, off + 4); const size = b.readUInt32LE(off + 4);
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(off + 10), rate: b.readUInt32LE(off + 12), bits: b.readUInt16LE(off + 22) };
    if (id === 'data') data = b.subarray(off + 8, off + 8 + size);
    off += 8 + size + (size % 2);
  }
  const n = data.length / 2 / fmt.ch; const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = data.readInt16LE(i * 2 * fmt.ch) / 32768;
  const out = new Float32Array(Math.floor(n * 16000 / fmt.rate));
  for (let i = 0; i < out.length; i++) { const t = i * fmt.rate / 16000; const j = Math.floor(t); const f = t - j; out[i] = (x[j] ?? 0) * (1 - f) + (x[j + 1] ?? 0) * f; }
  return out;
}
const audio = readWav(process.argv[2]);
console.log('samples', audio.length, 'seconds', audio.length / 16000);
for (const [enc, dec] of [['q8', 'q8'], ['fp32', 'q8'], ['fp16', 'q8'], ['fp32', 'fp32'], ['q4', 'q8']]) {
  try {
    const t0 = Date.now();
    const p = await pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: { encoder_model: enc, decoder_model_merged: dec }, device: 'cpu' });
    const r = await p(audio, { language: 'english', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5, return_timestamps: true });
    console.log(`RESULT enc=${enc} dec=${dec} ${Date.now() - t0}ms:`, JSON.stringify(r.text));
    await p.dispose?.();
  } catch (e) { console.log(`RESULT enc=${enc} dec=${dec} ERROR`, e.message); }
}
