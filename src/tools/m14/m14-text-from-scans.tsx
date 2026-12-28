import { useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { mergePdfs, OCR_LANGS, recognize, stopOcr, tidyOcrText, type OcrProgress } from '../../engines/ocr';
import { buildPdfJsLoadParams } from '../../engines/pdf-convert';
import { baseName, Btn, CopyBtn, DownloadBtn, FileDrop, formatMb, Notice, Panel, Progress, saveData, useInitialFile } from './m14-kit';

const PDF_SCALE = 2.2; // about 160 dpi for a letter or A4 page

export default function TextFromScans({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [langs, setLangs] = useState<string[]>(['eng']);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [pct, setPct] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [tidy, setTidy] = useState(false);
  const [pdf, setPdf] = useState<Uint8Array | null>(null);
  const [conf, setConf] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [makePdf, setMakePdf] = useState(true);

  const pick = (f: File) => {
    setFile(f);
    setText('');
    setPdf(null);
    setConf(null);
    setError('');
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return f.type.startsWith('image/') ? URL.createObjectURL(f) : '';
    });
  };
  useInitialFile(initialFile, onClearInitialFile, pick);

  const isPdf = file ? file.type === 'application/pdf' || /\.pdf$/i.test(file.name) : false;

  const toggleLang = (code: string) =>
    setLangs((prev) => (prev.includes(code) ? (prev.length > 1 ? prev.filter((c) => c !== code) : prev) : [...prev, code]));

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setText('');
    setPdf(null);
    const onProgress = (label: string) => (p: OcrProgress) => {
      setStatus(p.status.startsWith('recognizing') ? label : prettyStatus(p.status));
      setPct(p.progress);
    };
    try {
      if (!isPdf) {
        const r = await recognize(file, langs, { pdf: makePdf, onProgress: onProgress('Reading the text') });
        setText(r.text);
        setConf(r.confidence);
        setPdf(r.pdf ?? null);
      } else {
        const pdfjs = await import('pdfjs-dist');
        const doc = await pdfjs.getDocument(buildPdfJsLoadParams(new Uint8Array(await file.arrayBuffer()))).promise;
        const texts: string[] = [];
        const pdfParts: Uint8Array[] = [];
        let confSum = 0;
        for (let i = 1; i <= doc.numPages; i++) {
          setStatus(`Preparing page ${i} of ${doc.numPages}`);
          setPct(null);
          const page = await doc.getPage(i);
          const viewport = page.getViewport({ scale: PDF_SCALE });
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          const ctx = canvas.getContext('2d')!;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas } as never).promise;
          const r = await recognize(canvas, langs, { pdf: makePdf, onProgress: onProgress(`Reading page ${i} of ${doc.numPages}`) });
          texts.push(r.text.trim());
          confSum += r.confidence;
          if (r.pdf) pdfParts.push(r.pdf);
          setText(texts.join('\n\n'));
          canvas.width = 0;
        }
        setConf(confSum / doc.numPages);
        if (makePdf && pdfParts.length) {
          setStatus('Building the searchable PDF');
          setPdf(await mergePdfs(pdfParts));
        }
        void doc.destroy();
      }
    } catch (err) {
      setError(`${err instanceof Error ? err.message : String(err)}.`);
    } finally {
      setBusy(false);
      setPct(null);
      setStatus('');
    }
  };

  const shown = tidy ? tidyOcrText(text) : text;
  const stem = baseName(file?.name ?? 'scan');

  return (
    <div className="space-y-4" data-testid="text-from-scans">
      <Panel title="Scan or photo">
        <FileDrop accept="image/*,application/pdf,.pdf" onFiles={(f) => pick(f[0])} label="Choose a photo or scanned PDF" hint="Receipts, letters, book pages, screenshots." testId="ocr-pick" />
        <fieldset className="space-y-1">
          <legend className="fz-label">Languages in the document</legend>
          <div className="flex flex-wrap gap-2">
            {OCR_LANGS.map((l) => (
              <label key={l.code} className="fz-chip cursor-pointer">
                <input type="checkbox" checked={langs.includes(l.code)} onChange={() => toggleLang(l.code)} className="accent-[var(--ink)]" />
                {l.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={makePdf} onChange={() => setMakePdf((v) => !v)} className="w-4 h-4 accent-[var(--ink)]" />
          Also make a searchable PDF (you can then select and search the text)
        </label>
        <div className="flex flex-wrap gap-2 items-center">
          <Btn primary disabled={!file || busy} onClick={() => void run()} testId="ocr-run">Get the text</Btn>
          {busy && <Btn small onClick={() => void stopOcr().then(() => setBusy(false))}>Stop</Btn>}
          {file && <span className="text-xs text-[var(--ink-muted)]">{file.name}, {formatMb(file.size)}</span>}
        </div>
        {busy && <Progress value={pct} label={status || 'Starting the text reader'} />}
        {error && <Notice tone="error">{error}</Notice>}
        <Notice>Works offline. The text reader and its languages (about 10 MB) come with fizzbox., and nothing is uploaded. Clear, straight, well-lit pages give the best results.</Notice>
      </Panel>
      {(preview || text) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {preview && (
            <Panel title="Your image">
              <img src={preview} alt="Scanned page" className="w-full max-h-[520px] object-contain" />
            </Panel>
          )}
          <Panel
            title={conf !== null ? `Text (about ${Math.round(conf)}% sure)` : 'Text'}
            actions={
              text ? (
                <>
                  <CopyBtn text={shown} />
                  <DownloadBtn testId="ocr-txt" onClick={() => saveData(shown + '\n', `${stem}-text.txt`, 'text/plain')}>TXT</DownloadBtn>
                  {pdf && <DownloadBtn primary={false} testId="ocr-pdf" onClick={() => saveData(pdf, `${stem}-searchable.pdf`, 'application/pdf')}>Searchable PDF</DownloadBtn>}
                </>
              ) : undefined
            }
          >
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input type="checkbox" checked={tidy} onChange={() => setTidy((v) => !v)} className="accent-[var(--ink)]" />
              Join broken lines into paragraphs
            </label>
            <textarea aria-label="Recognised text" data-testid="ocr-text" className="fz-input font-mono-fz text-xs h-[420px]" value={shown} readOnly />
          </Panel>
        </div>
      )}
    </div>
  );
}

function prettyStatus(s: string): string {
  if (s.includes('loading tesseract core')) return 'Starting the text reader';
  if (s.includes('language') || s.includes('traineddata')) return 'Loading the language files';
  if (s.includes('initializ')) return 'Getting ready';
  return 'Working';
}
