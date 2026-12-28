import { useMemo, useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import {
  cuesToText,
  fixCues,
  formatTimestamp,
  parseOffset,
  parseSubtitles,
  parseTimestamp,
  serializeSubtitles,
  shiftCues,
  stretchCues,
  syncTwoPoints,
  type FixOptions
} from '../../engines/subtitles';
import { baseName, Btn, DownloadBtn, Field, FileDrop, Notice, Panel, Segmented, saveData, useInitialFile } from './m14-kit';

const SAMPLE = `1
00:00:01,000 --> 00:00:03,200
Welcome to fizzbox.

2
00:00:03,000 --> 00:00:05,500
These subtitles overlap a little.

3
00:00:06,000 --> 00:00:06,300
Too quick to read!

4
00:00:08,000 --> 00:00:10,000
<i>Shift, fix and convert them here.</i>
`;

const FPS = ['23.976', '24', '25', '29.97', '30', '50', '59.94', '60'];

export default function SubtitleTools({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const [name, setName] = useState('sample.srt');
  const [text, setText] = useState(SAMPLE);
  const [offset, setOffset] = useState('0');
  const [fromFps, setFromFps] = useState('');
  const [toFps, setToFps] = useState('');
  const [twoPoint, setTwoPoint] = useState(false);
  const [firstAt, setFirstAt] = useState('');
  const [lastAt, setLastAt] = useState('');
  const [fix, setFix] = useState<FixOptions>({ sort: true, removeEmpty: true, removeDuplicates: true, fixOverlaps: false, stripTags: false });
  const [minDur, setMinDur] = useState(false);
  const [outFormat, setOutFormat] = useState<'srt' | 'vtt' | 'txt'>('vtt');

  const load = async (f: File) => {
    const t = await f.text();
    setName(f.name);
    setText(t);
    setOutFormat(/\.vtt$/i.test(f.name) ? 'srt' : 'vtt');
  };
  useInitialFile(initialFile, onClearInitialFile, (f) => void load(f));

  const parsed = useMemo(() => parseSubtitles(text), [text]);
  const offsetMs = parseOffset(offset);
  const result = useMemo(() => {
    let cues = parsed.cues;
    if (twoPoint) {
      const a = parseTimestamp(firstAt);
      const b = parseTimestamp(lastAt);
      if (a !== null && b !== null) cues = syncTwoPoints(cues, a, b);
    } else if (offsetMs) {
      cues = shiftCues(cues, offsetMs);
    }
    const f1 = parseFloat(fromFps);
    const f2 = parseFloat(toFps);
    if (f1 > 0 && f2 > 0 && f1 !== f2) cues = stretchCues(cues, f1, f2);
    return fixCues(cues, { ...fix, minDurationMs: minDur ? 1000 : undefined, maxDurationMs: minDur ? 7000 : undefined, gapMs: fix.fixOverlaps ? 40 : 0 });
  }, [parsed, offsetMs, twoPoint, firstAt, lastAt, fromFps, toFps, fix, minDur]);

  const output = outFormat === 'txt' ? cuesToText(result.cues) : serializeSubtitles(result.cues, outFormat);
  const toggle = (k: keyof FixOptions) => setFix((p) => ({ ...p, [k]: !p[k] }));
  const nudge = (ms: number) => setOffset(String(((offsetMs ?? 0) + ms) / 1000));

  return (
    <div className="space-y-4" data-testid="subtitle-tools">
      <Panel title="Subtitle file">
        <FileDrop accept=".srt,.vtt,text/vtt,application/x-subrip" onFiles={(f) => void load(f[0])} label="Open SRT or VTT" hint="Or paste subtitles below." />
        <textarea
          aria-label="Subtitle text"
          className="fz-input font-mono-fz text-xs h-40"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setName('pasted.srt');
          }}
        />
        <p className="text-xs text-[var(--ink-muted)]">
          {name}: {parsed.cues.length} cues, read as {parsed.format.toUpperCase()}
          {parsed.cues.length > 0 && `, ${formatTimestamp(parsed.cues[0].start, 'srt')} to ${formatTimestamp(parsed.cues[parsed.cues.length - 1].end, 'srt')}`}
        </p>
        {parsed.warnings.length > 0 && <Notice tone="warn">{parsed.warnings.slice(0, 3).join(' ')}</Notice>}
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel title="Timing">
          <Segmented label="How to re-time" value={twoPoint ? 'two' : 'shift'} onChange={(v) => setTwoPoint(v === 'two')} options={[{ id: 'shift', label: 'Shift all' }, { id: 'two', label: 'Match two lines' }]} />
          {!twoPoint ? (
            <Field label="Shift by (seconds; negative = earlier)" htmlFor="sub-offset" hint="Also takes 750ms or -00:00:01,200.">
              <div className="flex gap-2">
                <input id="sub-offset" className="fz-input font-mono-fz" value={offset} onChange={(e) => setOffset(e.target.value)} />
                <Btn small onClick={() => nudge(-500)}>−0.5s</Btn>
                <Btn small onClick={() => nudge(500)}>+0.5s</Btn>
              </div>
              {offsetMs === null && <p className="text-[11px] text-[var(--accent-coral)] font-bold">That shift isn't a time fizzbox. can read.</p>}
            </Field>
          ) : (
            <>
              <Field label="First line should appear at" htmlFor="sub-first" hint={parsed.cues[0] ? `Now: ${formatTimestamp(parsed.cues[0].start, 'srt')}` : undefined}>
                <input id="sub-first" className="fz-input font-mono-fz" placeholder="00:00:02,500" value={firstAt} onChange={(e) => setFirstAt(e.target.value)} />
              </Field>
              <Field label="Last line should appear at" htmlFor="sub-last" hint={parsed.cues.length ? `Now: ${formatTimestamp(parsed.cues[parsed.cues.length - 1].start, 'srt')}` : undefined}>
                <input id="sub-last" className="fz-input font-mono-fz" placeholder="01:42:10,000" value={lastAt} onChange={(e) => setLastAt(e.target.value)} />
              </Field>
            </>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Made for (fps)" htmlFor="sub-from">
              <select id="sub-from" className="fz-select w-full" value={fromFps} onChange={(e) => setFromFps(e.target.value)}>
                <option value="">Keep</option>
                {FPS.map((f) => <option key={f}>{f}</option>)}
              </select>
            </Field>
            <Field label="Video plays at (fps)" htmlFor="sub-to">
              <select id="sub-to" className="fz-select w-full" value={toFps} onChange={(e) => setToFps(e.target.value)}>
                <option value="">Keep</option>
                {FPS.map((f) => <option key={f}>{f}</option>)}
              </select>
            </Field>
          </div>
        </Panel>
        <Panel title="Clean up">
          <div className="space-y-2 text-sm">
            <Check label="Put cues in time order" on={!!fix.sort} onToggle={() => toggle('sort')} />
            <Check label="Remove empty cues" on={!!fix.removeEmpty} onToggle={() => toggle('removeEmpty')} />
            <Check label="Remove repeated cues" on={!!fix.removeDuplicates} onToggle={() => toggle('removeDuplicates')} />
            <Check label="Stop cues overlapping" on={!!fix.fixOverlaps} onToggle={() => toggle('fixOverlaps')} />
            <Check label="Keep each cue on screen 1 to 7 seconds" on={minDur} onToggle={() => setMinDur((v) => !v)} />
            <Check label="Remove italics and other tags" on={!!fix.stripTags} onToggle={() => toggle('stripTags')} />
          </div>
          {result.changes.length > 0 && (
            <ul className="text-xs list-disc ps-5 text-[var(--ink-muted)]" data-testid="subtitle-changes">
              {result.changes.map((c) => <li key={c}>{c}</li>)}
            </ul>
          )}
        </Panel>
        <Panel title="Save">
          <Segmented label="Save as" value={outFormat} onChange={setOutFormat} options={[{ id: 'srt', label: 'SRT' }, { id: 'vtt', label: 'WebVTT' }, { id: 'txt', label: 'Plain text' }]} />
          <DownloadBtn testId="subtitle-download" disabled={result.cues.length === 0} onClick={() => saveData(output, `${baseName(name)}.${outFormat}`, outFormat === 'vtt' ? 'text/vtt' : outFormat === 'srt' ? 'application/x-subrip' : 'text/plain')}>
            Download {outFormat.toUpperCase()}
          </DownloadBtn>
          <p className="text-xs text-[var(--ink-muted)]">{result.cues.length} cues in the result.</p>
        </Panel>
      </div>

      <Panel title="Preview">
        <div className="overflow-x-auto max-h-80 fz-scroll-area">
          <table className="w-full text-xs font-mono-fz">
            <thead>
              <tr className="text-start text-[var(--ink-muted)]">
                <th className="text-start p-1.5">#</th>
                <th className="text-start p-1.5">Start</th>
                <th className="text-start p-1.5">End</th>
                <th className="text-start p-1.5">Text</th>
              </tr>
            </thead>
            <tbody>
              {result.cues.slice(0, 300).map((c, i) => (
                <tr key={i} className={i % 2 ? 'bg-[var(--bg-subtle)]' : ''}>
                  <td className="p-1.5">{i + 1}</td>
                  <td className="p-1.5 whitespace-nowrap">{formatTimestamp(c.start, 'srt')}</td>
                  <td className="p-1.5 whitespace-nowrap">{formatTimestamp(c.end, 'srt')}</td>
                  <td className="p-1.5 whitespace-pre-wrap font-sans">{c.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function Check({ label, on, onToggle }: { label: string; on: boolean; onToggle: () => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input type="checkbox" checked={on} onChange={onToggle} className="w-4 h-4 accent-[var(--ink)]" />
      <span>{label}</span>
    </label>
  );
}
