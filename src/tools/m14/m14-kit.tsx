// Small shared pieces for the M14.1 tools, built on fizzbox.'s design tokens.
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Download, FileUp, Loader2 } from 'lucide-react';

export function Panel({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`p-4 sm:p-5 fz-surface space-y-3 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-sm font-extrabold tracking-tight">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Btn({
  children,
  onClick,
  primary,
  disabled,
  title,
  testId,
  small
}: {
  children: ReactNode;
  onClick?: () => void;
  primary?: boolean;
  disabled?: boolean;
  title?: string;
  testId?: string;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`fz-btn ${primary ? 'fz-btn-primary' : ''} ${small ? '!px-3 !py-1.5 text-xs' : 'text-sm'} font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      {children}
    </button>
  );
}

export function FileDrop({
  accept,
  multiple,
  onFiles,
  label,
  hint,
  testId
}: {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  label: string;
  hint?: string;
  testId?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`fz-dropzone-striped p-5 text-center space-y-2 transition-colors ${over ? 'bg-[var(--bg-subtle)]' : ''}`}
      style={{ border: 'var(--border)', borderStyle: 'dashed', borderRadius: 'var(--radius-md)' }}
    >
      <button
        type="button"
        data-testid={testId}
        onClick={() => inputRef.current?.click()}
        className="fz-btn fz-btn-primary text-sm font-bold cursor-pointer"
      >
        <FileUp className="w-4 h-4" aria-hidden="true" />
        {label}
      </button>
      {hint && <p className="text-xs text-[var(--ink-muted)]">{hint}</p>}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}

export function Field({ label, children, hint, htmlFor }: { label: string; children: ReactNode; hint?: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block fz-label">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] text-[var(--ink-muted)]">{hint}</p>}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label
}: {
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 p-1 bg-[var(--bg-subtle)]" style={{ borderRadius: 'var(--radius-sm)', border: 'var(--border)' }}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${value === o.id ? 'bg-[var(--ink)] text-[var(--bg)]' : 'text-[var(--ink)] hover:bg-[var(--surface)]'}`}
          style={{ borderRadius: 'calc(var(--radius-sm) - 2px)' }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'ok'; children: ReactNode }) {
  const bg = tone === 'error' ? 'var(--accent-coral)' : tone === 'warn' ? 'var(--accent-yellow)' : tone === 'ok' ? 'var(--accent-mint)' : 'var(--bg-subtle)';
  const fg = tone === 'info' ? 'var(--ink)' : '#111111';
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className="p-3 text-xs font-semibold leading-relaxed" style={{ background: bg, color: fg, border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
      {children}
    </div>
  );
}

export function Progress({ value, label }: { value: number | null; label: string }) {
  const pct = value === null ? null : Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="space-y-1" role="progressbar" aria-label={label} aria-valuenow={pct ?? undefined} aria-valuemin={0} aria-valuemax={100}>
      <div className="flex items-center justify-between text-xs font-semibold">
        <span className="flex items-center gap-1.5">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          {label}
        </span>
        {pct !== null && <span className="font-mono-fz">{pct}%</span>}
      </div>
      <div className="h-2 bg-[var(--bg-subtle)] overflow-hidden" style={{ borderRadius: 999, border: 'var(--border)' }}>
        <div
          className={`h-full bg-[var(--accent-mint)] ${pct === null ? 'animate-pulse w-1/3' : ''}`}
          style={pct === null ? undefined : { width: `${pct}%`, transition: 'width 200ms ease' }}
        />
      </div>
    </div>
  );
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function saveData(data: Uint8Array | string, filename: string, mime: string): void {
  const part: BlobPart = typeof data === 'string' ? data : (data.slice().buffer as ArrayBuffer);
  saveBlob(new Blob([part], { type: mime }), filename);
}

export function DownloadBtn({ onClick, children, primary = true, disabled, testId }: { onClick: () => void; children: ReactNode; primary?: boolean; disabled?: boolean; testId?: string }) {
  return (
    <Btn onClick={onClick} primary={primary} disabled={disabled} testId={testId}>
      <Download className="w-4 h-4" aria-hidden="true" />
      {children}
    </Btn>
  );
}

export function baseName(name: string): string {
  const i = name.lastIndexOf('.');
  return (i > 0 ? name.slice(0, i) : name) || 'fizzbox';
}

export function formatMb(bytes: number): string {
  if (bytes < 1048576) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1048576).toFixed(bytes > 10 * 1048576 ? 0 : 1)} MB`;
}

/** Consumes a file handed over by the app (drop, share or the universal picker) exactly once. */
export function useInitialFile(initialFile: File | null | undefined, onClear: (() => void) | undefined, onFile: (f: File) => void): void {
  const cb = useRef(onFile);
  cb.current = onFile;
  useEffect(() => {
    if (!initialFile) return;
    cb.current(initialFile);
    onClear?.();
  }, [initialFile, onClear]);
}

export function CopyBtn({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Btn
      small
      disabled={!text}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? 'Copied' : label}
    </Btn>
  );
}

/** A model or engine download notice with the size and a privacy note. */
export function DownloadNote({ mb, what, cached }: { mb: number; what: string; cached: boolean }) {
  if (cached) return <Notice tone="ok">{what.charAt(0).toUpperCase() + what.slice(1)} is saved on this device, so this tool works offline.</Notice>;
  return (
    <Notice>
      The first run downloads {what} (about {mb} MB) from fizzbox.'s own site. It then stays on this device and works offline. Your files are never uploaded.
    </Notice>
  );
}
