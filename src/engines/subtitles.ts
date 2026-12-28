// Subtitle tools: parse, shift, stretch, tidy and convert SRT and WebVTT files. Pure functions.

export interface Cue {
  start: number; // milliseconds
  end: number;
  text: string;
  id?: string;
  settings?: string; // VTT cue settings, e.g. "align:start"
}

export type SubtitleFormat = 'srt' | 'vtt';

const TIME_RE = /(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?/;

export function parseTimestamp(raw: string): number | null {
  const m = TIME_RE.exec(raw.trim());
  if (!m) return null;
  const h = m[1] ? parseInt(m[1], 10) : 0;
  const min = parseInt(m[2], 10);
  const s = parseInt(m[3], 10);
  const ms = m[4] ? parseInt(m[4].padEnd(3, '0'), 10) : 0;
  if (min > 59 || s > 59) return null;
  return ((h * 60 + min) * 60 + s) * 1000 + ms;
}

export function formatTimestamp(ms: number, format: SubtitleFormat): string {
  const safe = Math.max(0, Math.round(ms));
  const h = Math.floor(safe / 3_600_000);
  const m = Math.floor((safe % 3_600_000) / 60_000);
  const s = Math.floor((safe % 60_000) / 1000);
  const rest = safe % 1000;
  const sep = format === 'srt' ? ',' : '.';
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(rest).padStart(3, '0')}`;
}

export function detectFormat(text: string): SubtitleFormat {
  return /^\uFEFF?WEBVTT/.test(text.trimStart()) ? 'vtt' : 'srt';
}

export function parseSubtitles(input: string): { cues: Cue[]; format: SubtitleFormat; warnings: string[] } {
  const format = detectFormat(input);
  const warnings: string[] = [];
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blocks = text.split(/\n{2,}/);
  const cues: Cue[] = [];
  for (const rawBlock of blocks) {
    const lines = rawBlock.split('\n').filter((l, i, arr) => !(i === arr.length - 1 && l === ''));
    if (lines.length === 0) continue;
    if (/^WEBVTT/.test(lines[0]) || /^(NOTE|STYLE|REGION)\b/.test(lines[0])) continue;
    const arrowIdx = lines.findIndex((l) => l.includes('-->'));
    if (arrowIdx === -1) {
      if (lines.some((l) => l.trim())) warnings.push(`Skipped a block with no timing: "${lines[0].slice(0, 40)}"`);
      continue;
    }
    const [left, rightWithSettings] = lines[arrowIdx].split('-->');
    const rightParts = rightWithSettings.trim().split(/\s+/);
    const start = parseTimestamp(left);
    const end = parseTimestamp(rightParts[0] ?? '');
    if (start === null || end === null) {
      warnings.push(`Skipped a cue with an unreadable time: "${lines[arrowIdx].slice(0, 60)}"`);
      continue;
    }
    const id = arrowIdx > 0 ? lines.slice(0, arrowIdx).join(' ').trim() : undefined;
    const settings = rightParts.slice(1).join(' ') || undefined;
    cues.push({ start, end, text: lines.slice(arrowIdx + 1).join('\n'), id: id || undefined, settings });
  }
  return { cues, format, warnings };
}

export function serializeSubtitles(cues: Cue[], format: SubtitleFormat): string {
  if (format === 'vtt') {
    const body = cues
      .map((c) => {
        const head = c.id && !/^\d+$/.test(c.id) ? `${c.id}\n` : '';
        const settings = c.settings ? ` ${c.settings}` : '';
        return `${head}${formatTimestamp(c.start, 'vtt')} --> ${formatTimestamp(c.end, 'vtt')}${settings}\n${c.text}`;
      })
      .join('\n\n');
    return `WEBVTT\n\n${body}\n`;
  }
  return (
    cues
      .map((c, i) => `${i + 1}\n${formatTimestamp(c.start, 'srt')} --> ${formatTimestamp(c.end, 'srt')}\n${stripVttTags(c.text)}`)
      .join('\n\n') + '\n'
  );
}

function stripVttTags(text: string): string {
  // SRT players understand <b>, <i>, <u> and <font>; drop VTT-only voice and class tags.
  return text.replace(/<\/?(?:v|c|lang|ruby|rt)(?:[.\s][^>]*)?>/g, '').replace(/<\d{2}:\d{2}[^>]*>/g, '');
}

/** Moves every cue by `offsetMs` (negative = earlier). Cues pushed before 0 are clamped. */
export function shiftCues(cues: Cue[], offsetMs: number): Cue[] {
  return cues
    .map((c) => ({ ...c, start: c.start + offsetMs, end: c.end + offsetMs }))
    .filter((c) => c.end > 0)
    .map((c) => ({ ...c, start: Math.max(0, c.start) }));
}

/** Re-times subtitles made for one frame rate to another (e.g. 25 -> 23.976). */
export function stretchCues(cues: Cue[], fromFps: number, toFps: number): Cue[] {
  if (!(fromFps > 0 && toFps > 0)) return cues;
  const factor = fromFps / toFps;
  return cues.map((c) => ({ ...c, start: c.start * factor, end: c.end * factor }));
}

/** Two-point sync: maps the first cue to `firstAt` and the last cue to `lastAt` (milliseconds). */
export function syncTwoPoints(cues: Cue[], firstAt: number, lastAt: number): Cue[] {
  if (cues.length < 2) return cues.length === 1 ? shiftCues(cues, firstAt - cues[0].start) : cues;
  const a = cues[0].start;
  const b = cues[cues.length - 1].start;
  if (b === a) return shiftCues(cues, firstAt - a);
  const scale = (lastAt - firstAt) / (b - a);
  return cues.map((c) => ({ ...c, start: firstAt + (c.start - a) * scale, end: firstAt + (c.end - a) * scale }));
}

export interface FixOptions {
  sort?: boolean;
  removeEmpty?: boolean;
  removeDuplicates?: boolean;
  fixOverlaps?: boolean;
  minDurationMs?: number;
  maxDurationMs?: number;
  stripTags?: boolean;
  gapMs?: number;
}

export function fixCues(cues: Cue[], opts: FixOptions): { cues: Cue[]; changes: string[] } {
  const changes: string[] = [];
  let out = cues.map((c) => ({ ...c }));
  if (opts.stripTags) {
    let n = 0;
    out = out.map((c) => {
      const t = c.text.replace(/<[^>]+>/g, '').replace(/\{\\[^}]*\}/g, '');
      if (t !== c.text) n++;
      return { ...c, text: t };
    });
    if (n) changes.push(`Removed formatting tags from ${n} cues`);
  }
  if (opts.removeEmpty) {
    const before = out.length;
    out = out.filter((c) => c.text.trim().length > 0);
    if (before - out.length) changes.push(`Removed ${before - out.length} empty cues`);
  }
  let swapped = 0;
  out = out.map((c) => {
    if (c.end < c.start) {
      swapped++;
      return { ...c, start: c.end, end: c.start };
    }
    return c;
  });
  if (swapped) changes.push(`Fixed ${swapped} cues whose end came before their start`);
  if (opts.sort) {
    const sorted = [...out].sort((x, y) => x.start - y.start || x.end - y.end);
    if (sorted.some((c, i) => c !== out[i])) changes.push('Put cues back in time order');
    out = sorted;
  }
  if (opts.removeDuplicates) {
    const before = out.length;
    out = out.filter((c, i) => i === 0 || !(c.start === out[i - 1].start && c.end === out[i - 1].end && c.text === out[i - 1].text));
    if (before - out.length) changes.push(`Removed ${before - out.length} duplicate cues`);
  }
  if (opts.minDurationMs) {
    let n = 0;
    out = out.map((c, i) => {
      if (c.end - c.start >= opts.minDurationMs!) return c;
      n++;
      const next = out[i + 1];
      const limit = next ? next.start - (opts.gapMs ?? 0) : Infinity;
      return { ...c, end: Math.max(c.end, Math.min(c.start + opts.minDurationMs!, limit)) };
    });
    if (n) changes.push(`Lengthened ${n} cues that were on screen too briefly`);
  }
  if (opts.maxDurationMs) {
    let n = 0;
    out = out.map((c) => {
      if (c.end - c.start <= opts.maxDurationMs!) return c;
      n++;
      return { ...c, end: c.start + opts.maxDurationMs! };
    });
    if (n) changes.push(`Shortened ${n} cues that stayed too long`);
  }
  if (opts.fixOverlaps) {
    let n = 0;
    const gap = opts.gapMs ?? 0;
    out = out.map((c, i) => {
      const next = out[i + 1];
      if (next && c.end > next.start - gap) {
        n++;
        return { ...c, end: Math.max(c.start + 1, next.start - gap) };
      }
      return c;
    });
    if (n) changes.push(`Trimmed ${n} cues that overlapped the next one`);
  }
  return { cues: out, changes };
}

/** Parses "+1.5", "-2s", "-00:00:01,200", "750ms" into milliseconds. */
export function parseOffset(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const sign = s.startsWith('-') ? -1 : 1;
  const body = s.replace(/^[+-]/, '').trim();
  if (/^\d+(\.\d+)?\s*ms$/i.test(body)) return sign * parseFloat(body);
  if (/^\d+(\.\d+)?\s*s?$/i.test(body)) return sign * Math.round(parseFloat(body) * 1000);
  const ts = parseTimestamp(body);
  return ts === null ? null : sign * ts;
}

/** Cues to plain transcript text. */
export function cuesToText(cues: Cue[]): string {
  return cues.map((c) => c.text.replace(/<[^>]+>/g, '')).join('\n');
}

/** Whisper-style chunks ({ text, timestamp: [startS, endS | null] }) to subtitle cues. */
export function chunksToCues(chunks: Array<{ text: string; timestamp: [number, number | null] }>, durationS: number): Cue[] {
  return chunks
    .filter((c) => c.text.trim())
    .map((c, i, arr) => {
      const start = c.timestamp[0] ?? 0;
      const end = c.timestamp[1] ?? arr[i + 1]?.timestamp[0] ?? durationS;
      return { start: Math.round(start * 1000), end: Math.round(Math.max(end, start + 0.5) * 1000), text: c.text.trim() };
    });
}
