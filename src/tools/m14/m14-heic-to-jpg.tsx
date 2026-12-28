import { useEffect, useState } from 'react';
import { zipSync } from 'fflate';
import type { ToolComponentProps } from '../../types/tool';
import { baseName, Btn, DownloadBtn, Field, FileDrop, formatMb, Notice, Panel, Progress, Segmented, saveBlob, saveData, useInitialFile } from './m14-kit';

interface Item {
  id: string;
  file: File;
  status: 'waiting' | 'working' | 'done' | 'error';
  out?: Blob;
  url?: string;
  error?: string;
}

export default function HeicToJpg({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [quality, setQuality] = useState(0.9);
  const [busy, setBusy] = useState(false);

  const add = (files: File[]) => {
    setItems((prev) => [...prev, ...files.map((file) => ({ id: `${file.name}-${file.size}-${Math.random()}`, file, status: 'waiting' as const }))]);
  };
  useInitialFile(initialFile, onClearInitialFile, (f) => add([f]));

  useEffect(() => () => items.forEach((i) => i.url && URL.revokeObjectURL(i.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const convertAll = async () => {
    setBusy(true);
    const { heicTo } = await import('heic-to');
    for (const item of items) {
      if (item.status === 'done') continue;
      setItems((p) => p.map((x) => (x.id === item.id ? { ...x, status: 'working' } : x)));
      try {
        const out = await heicTo({ blob: item.file, type: format, quality });
        const url = URL.createObjectURL(out);
        setItems((p) => p.map((x) => (x.id === item.id ? { ...x, status: 'done', out, url } : x)));
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setItems((p) => p.map((x) => (x.id === item.id ? { ...x, status: 'error', error: `Couldn't read this photo (${message}).` } : x)));
      }
    }
    setBusy(false);
  };

  const ext = format === 'image/jpeg' ? 'jpg' : 'png';
  const done = items.filter((i) => i.status === 'done' && i.out);
  const downloadZip = async () => {
    const entries: Record<string, Uint8Array> = {};
    for (const i of done) entries[`${baseName(i.file.name)}.${ext}`] = new Uint8Array(await i.out!.arrayBuffer());
    saveData(zipSync(entries, { level: 0 }), 'heic-photos.zip', 'application/zip');
  };

  return (
    <div className="space-y-4" data-testid="heic-to-jpg">
      <Panel title="iPhone photos (HEIC)">
        <FileDrop accept=".heic,.heif,image/heic,image/heif" multiple onFiles={add} label="Choose HEIC photos" hint="Photos are converted on this device and never uploaded." testId="heic-pick" />
        <div className="flex flex-wrap items-end gap-4">
          <Segmented label="Save as" value={format} onChange={setFormat} options={[{ id: 'image/jpeg', label: 'JPG' }, { id: 'image/png', label: 'PNG' }]} />
          {format === 'image/jpeg' && (
            <Field label={`JPG quality: ${Math.round(quality * 100)}%`} htmlFor="heic-q">
              <input id="heic-q" type="range" min={0.5} max={1} step={0.05} value={quality} onChange={(e) => setQuality(parseFloat(e.target.value))} className="w-48" />
            </Field>
          )}
          <Btn primary disabled={busy || items.length === 0 || items.every((i) => i.status === 'done')} onClick={() => void convertAll()} testId="heic-convert">
            Convert {items.length > 0 ? `${items.length} photo${items.length > 1 ? 's' : ''}` : ''}
          </Btn>
          {done.length > 1 && <DownloadBtn primary={false} onClick={() => void downloadZip()}>All as ZIP</DownloadBtn>}
          {items.length > 0 && <Btn small onClick={() => setItems([])}>Clear</Btn>}
        </div>
        {busy && <Progress value={items.length ? done.length / items.length : null} label="Converting photos" />}
      </Panel>
      {items.length === 0 ? (
        <Notice>Newer iPhones save photos as HEIC, which many websites and Windows apps can't open. Convert them here to JPG or PNG. Live Photos keep their still image.</Notice>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {items.map((i) => (
            <div key={i.id} className="p-2 fz-surface space-y-2">
              <div className="aspect-square bg-[var(--bg-subtle)] flex items-center justify-center overflow-hidden" style={{ borderRadius: 'var(--radius-sm)' }}>
                {i.url ? <img src={i.url} alt={i.file.name} className="w-full h-full object-cover" /> : <span className="text-xs text-[var(--ink-muted)]">{i.status === 'working' ? 'Converting…' : 'HEIC'}</span>}
              </div>
              <p className="text-xs font-bold truncate" title={i.file.name}>{i.file.name}</p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                {formatMb(i.file.size)}
                {i.out && ` → ${formatMb(i.out.size)}`}
              </p>
              {i.error && <p className="text-[11px] font-bold text-[var(--accent-coral)]">{i.error}</p>}
              {i.out && <DownloadBtn primary={false} onClick={() => saveBlob(i.out!, `${baseName(i.file.name)}.${ext}`)}>{ext.toUpperCase()}</DownloadBtn>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
