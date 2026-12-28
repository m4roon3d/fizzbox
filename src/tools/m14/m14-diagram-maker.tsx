import { useEffect, useRef, useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { DIAGRAM_TEMPLATES, renderDiagram, svgToPng, type DiagramTheme } from '../../engines/diagram';
import { CopyBtn, DownloadBtn, Field, Notice, Panel, saveBlob, saveData } from './m14-kit';

const STORAGE_KEY = 'fz_diagram_draft';

export default function DiagramMaker(_props: ToolComponentProps) {
  const [code, setCode] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || DIAGRAM_TEMPLATES[0].code;
    } catch {
      return DIAGRAM_TEMPLATES[0].code;
    }
  });
  const [theme, setTheme] = useState<DiagramTheme>('fizzbox');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  const [rendering, setRendering] = useState(false);
  const [transparent, setTransparent] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    setRendering(true);
    const t = setTimeout(() => {
      renderDiagram(code, theme)
        .then((out) => {
          if (mine !== seq.current) return;
          setSvg(out);
          setError('');
        })
        .catch((err: unknown) => {
          if (mine !== seq.current) return;
          setError(err instanceof Error ? err.message.split('\n').slice(0, 4).join('\n') : String(err));
        })
        .finally(() => mine === seq.current && setRendering(false));
      try {
        localStorage.setItem(STORAGE_KEY, code);
      } catch {
        // storage may be full or blocked
      }
    }, 300);
    return () => clearTimeout(t);
  }, [code, theme]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(320px,2fr)_3fr] gap-4" data-testid="diagram-maker">
      <Panel title="Diagram text">
        <div className="flex flex-wrap gap-1.5">
          {DIAGRAM_TEMPLATES.map((t) => (
            <button key={t.id} type="button" className="fz-chip cursor-pointer text-xs font-bold" onClick={() => setCode(t.code)}>
              {t.label}
            </button>
          ))}
        </div>
        <textarea
          aria-label="Diagram text"
          data-testid="diagram-code"
          spellCheck={false}
          className="fz-input font-mono-fz text-xs h-[360px] leading-relaxed"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <Field label="Style" htmlFor="diagram-theme">
          <select id="diagram-theme" className="fz-select" value={theme} onChange={(e) => setTheme(e.target.value as DiagramTheme)}>
            <option value="fizzbox">fizzbox.</option>
            <option value="default">Classic</option>
            <option value="neutral">Neutral</option>
            <option value="forest">Forest</option>
            <option value="dark">Dark</option>
          </select>
        </Field>
        <p className="text-xs text-[var(--ink-muted)]">Uses Mermaid syntax. Your text is saved in this browser as you type.</p>
      </Panel>
      <Panel
        title={rendering ? 'Preview (updating…)' : 'Preview'}
        actions={
          svg ? (
            <>
              <DownloadBtn testId="diagram-svg" onClick={() => saveData(svg, 'diagram.svg', 'image/svg+xml')}>SVG</DownloadBtn>
              <DownloadBtn primary={false} testId="diagram-png" onClick={() => void svgToPng(svg, 2, transparent ? null : theme === 'dark' ? '#1e1e24' : '#ffffff').then((b) => saveBlob(b, 'diagram.png'))}>
                PNG
              </DownloadBtn>
              <CopyBtn text={code} label="Copy text" />
            </>
          ) : undefined
        }
      >
        {error && <Notice tone="warn">{error}</Notice>}
        <div
          data-testid="diagram-preview"
          className={`overflow-auto p-4 min-h-[300px] flex items-start justify-center ${theme === 'dark' ? 'bg-[#1e1e24]' : 'bg-white'}`}
          style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)', opacity: error ? 0.5 : 1 }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input type="checkbox" checked={transparent} onChange={() => setTransparent((v) => !v)} className="accent-[var(--ink)]" />
          See-through PNG background
        </label>
      </Panel>
    </div>
  );
}
