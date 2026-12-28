import { useEffect, useRef, useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { removeBackgroundAi, type DownloadProgress } from '../../engines/ai-client';
import { BG_MODEL, isModelCached } from '../../engines/engine-assets';
import { CHECKERBOARD_STYLE } from '../images/m8-1-shared';
import { baseName, Btn, DownloadBtn, DownloadNote, Field, FileDrop, formatMb, Notice, Panel, Progress, Segmented, saveBlob, useInitialFile } from './m14-kit';

type Bg = 'transparent' | 'white' | 'colour';

export default function AiBackgroundRemover({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState('');
  const [cut, setCut] = useState<ImageData | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [error, setError] = useState('');
  const [cached, setCached] = useState(false);
  const [bg, setBg] = useState<Bg>('transparent');
  const [colour, setColour] = useState('#f4d35e');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    void isModelCached(BG_MODEL).then(setCached);
  }, []);

  const load = (f: File) => {
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) && !/\.(png|jpe?g|webp)$/i.test(f.name)) {
      setError('Choose a PNG, JPG or WebP photo.');
      return;
    }
    setError('');
    setCut(null);
    setFile(f);
    setSrcUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(f);
    });
  };
  useInitialFile(initialFile, onClearInitialFile, load);

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setError('');
    setProgress(null);
    try {
      const result = await removeBackgroundAi(file, setProgress);
      setCut(result);
      setCached(true);
    } catch (err) {
      setError(
        `${err instanceof Error ? err.message : String(err)}. ${navigator.onLine ? '' : 'The first run needs an internet connection to download the model.'}`.trim()
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !cut) return;
    canvas.width = cut.width;
    canvas.height = cut.height;
    const ctx = canvas.getContext('2d')!;
    const layer = document.createElement('canvas');
    layer.width = cut.width;
    layer.height = cut.height;
    layer.getContext('2d')!.putImageData(cut, 0, 0);
    ctx.clearRect(0, 0, cut.width, cut.height);
    if (bg !== 'transparent') {
      ctx.fillStyle = bg === 'white' ? '#ffffff' : colour;
      ctx.fillRect(0, 0, cut.width, cut.height);
    }
    ctx.drawImage(layer, 0, 0);
  }, [cut, bg, colour]);

  const download = () => {
    const type = bg === 'transparent' ? 'image/png' : 'image/jpeg';
    canvasRef.current?.toBlob((b) => b && saveBlob(b, `${baseName(file?.name ?? 'photo')}-cutout.${type === 'image/png' ? 'png' : 'jpg'}`), type, 0.92);
  };

  const downloading = progress && progress.total > 0 && progress.loaded < progress.total;

  return (
    <div className="space-y-4" data-testid="ai-background-remover">
      <Panel title="Photo">
        <FileDrop accept="image/png,image/jpeg,image/webp" onFiles={(f) => load(f[0])} label="Choose a photo" hint="People, pets and products work best." testId="bg-pick" />
        <DownloadNote mb={BG_MODEL.approxMb} what="the background removal model" cached={cached} />
        <div className="flex flex-wrap gap-2 items-center">
          <Btn primary disabled={!file || busy} onClick={() => void run()} testId="bg-run">
            Remove background
          </Btn>
          {file && <span className="text-xs text-[var(--ink-muted)]">{file.name}, {formatMb(file.size)}</span>}
        </div>
        {busy && (
          <Progress
            value={downloading ? progress!.loaded / progress!.total : null}
            label={downloading ? `Downloading the model, ${formatMb(progress!.loaded)} of ${formatMb(progress!.total)}` : 'Finding the subject'}
          />
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </Panel>
      {(srcUrl || cut) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Panel title="Before">
            {srcUrl && <img src={srcUrl} alt="Original" className="max-h-[420px] w-full object-contain" style={{ borderRadius: 'var(--radius-sm)' }} />}
          </Panel>
          <Panel
            title="After"
            actions={cut ? <DownloadBtn testId="bg-download" onClick={download}>{bg === 'transparent' ? 'PNG' : 'JPG'}</DownloadBtn> : undefined}
          >
            {cut ? (
              <>
                <div style={CHECKERBOARD_STYLE} className="flex justify-center" >
                  <canvas ref={canvasRef} className="max-h-[420px] max-w-full h-auto" aria-label="Photo with the background removed" />
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <Segmented label="Background" value={bg} onChange={setBg} options={[{ id: 'transparent', label: 'See-through' }, { id: 'white', label: 'White' }, { id: 'colour', label: 'Colour' }]} />
                  {bg === 'colour' && (
                    <Field label="Colour" htmlFor="bg-colour">
                      <input id="bg-colour" type="color" value={colour} onChange={(e) => setColour(e.target.value)} className="h-9 w-14 cursor-pointer" />
                    </Field>
                  )}
                </div>
              </>
            ) : (
              <p className="text-sm text-[var(--ink-muted)] py-10 text-center">The cut-out appears here.</p>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
