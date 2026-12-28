import { useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { buildDocx, extractPdfLayout, type PageLayout } from '../../engines/pdf-to-docx';
import { buildPdfJsLoadParams } from '../../engines/pdf-convert';
import { baseName, Btn, DownloadBtn, FileDrop, formatMb, Notice, Panel, Progress, saveData, useInitialFile } from './m14-kit';

export default function PdfToWord({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState('');
  const [pct, setPct] = useState<number | null>(null);
  const [pages, setPages] = useState<PageLayout[] | null>(null);
  const [docx, setDocx] = useState<Uint8Array | null>(null);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);

  const pick = (f: File) => {
    setFile(f);
    setPages(null);
    setDocx(null);
    setError('');
    setNeedsPassword(false);
  };
  useInitialFile(initialFile, onClearInitialFile, pick);

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setDocx(null);
    try {
      const pdfjs = await import('pdfjs-dist');
      setStep('Opening the PDF');
      const doc = await pdfjs.getDocument(buildPdfJsLoadParams(new Uint8Array(await file.arrayBuffer()), password || undefined)).promise;
      const layout = await extractPdfLayout(doc, (i, n) => {
        setStep(`Reading page ${i} of ${n}`);
        setPct(i / n);
      });
      void doc.destroy();
      setPages(layout);
      const chars = layout.reduce((n, p) => n + p.charCount, 0);
      if (chars < 20 * layout.length) {
        setError('This PDF has little or no real text, so it looks like a scan. Use Text from Scans to read it first.');
        if (chars === 0) return;
      }
      setStep('Writing the Word file');
      setPct(null);
      setDocx(await buildDocx(layout, baseName(file.name)));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/password/i.test(msg)) {
        setNeedsPassword(true);
        setError(password ? 'That password is not right.' : 'This PDF is locked. Enter its password to convert it.');
      } else setError(`${msg}.`);
    } finally {
      setBusy(false);
      setPct(null);
      setStep('');
    }
  };

  const blockCount = pages?.reduce((n, p) => n + p.blocks.length, 0) ?? 0;

  return (
    <div className="space-y-4" data-testid="pdf-to-word">
      <Panel title="PDF">
        <FileDrop accept="application/pdf,.pdf" onFiles={(f) => pick(f[0])} label="Choose a PDF" hint="Converted on this device. Nothing is uploaded." testId="p2w-pick" />
        {needsPassword && (
          <input type="password" className="fz-input max-w-xs" placeholder="PDF password" aria-label="PDF password" value={password} onChange={(e) => setPassword(e.target.value)} />
        )}
        <div className="flex flex-wrap gap-2 items-center">
          <Btn primary disabled={!file || busy} onClick={() => void run()} testId="p2w-run">Convert to Word</Btn>
          {file && <span className="text-xs text-[var(--ink-muted)]">{file.name}, {formatMb(file.size)}</span>}
        </div>
        {busy && <Progress value={pct} label={step} />}
        {error && <Notice tone={docx ? 'warn' : 'error'}>{error}</Notice>}
        <Notice>Keeps the text, headings, bold, italics and lists, with each PDF page starting a new Word page. Pictures, tables and exact positions aren't copied, so check the layout in Word.</Notice>
      </Panel>
      {docx && pages && (
        <Panel title="Ready" actions={<DownloadBtn testId="p2w-download" onClick={() => saveData(docx, `${baseName(file!.name)}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')}>Download .docx</DownloadBtn>}>
          <p className="text-sm">
            {pages.length} page{pages.length === 1 ? '' : 's'}, {blockCount} paragraphs and headings, {formatMb(docx.byteLength)}.
          </p>
          <div className="max-h-96 overflow-auto fz-scroll-area p-4 bg-[var(--surface)] space-y-2" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }} data-testid="p2w-preview">
            {pages.slice(0, 3).flatMap((p, pi) =>
              p.blocks.slice(0, 40).map((b, bi) => {
                const text = b.runs.map((r) => r.text).join('');
                if (b.kind === 'heading1') return <h3 key={`${pi}-${bi}`} className="text-lg font-extrabold">{text}</h3>;
                if (b.kind === 'heading2') return <h4 key={`${pi}-${bi}`} className="text-base font-bold">{text}</h4>;
                if (b.kind === 'bullet') return <p key={`${pi}-${bi}`} className="text-sm ps-4">• {text}</p>;
                return <p key={`${pi}-${bi}`} className="text-sm leading-relaxed">{text}</p>;
              })
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
