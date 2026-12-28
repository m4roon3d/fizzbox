// PDF to Word: reads the text layer of each page with PDF.js, rebuilds lines, paragraphs and headings,
// and writes an editable .docx. Scanned pages have no text layer; those need OCR first.
import type { PDFDocumentProxy } from 'pdfjs-dist';

export interface TextRun {
  str: string;
  x: number;
  y: number; // distance from the top of the page
  width: number;
  size: number;
  bold: boolean;
  italic: boolean;
}

export interface Block {
  kind: 'heading1' | 'heading2' | 'paragraph' | 'bullet';
  runs: Array<{ text: string; bold: boolean; italic: boolean; size: number }>;
}

export interface PageLayout {
  blocks: Block[];
  charCount: number;
}

interface Line {
  y: number;
  x: number;
  size: number;
  runs: TextRun[];
}

const BULLET_RE = /^\s*([•●▪◦‣∙·\-–*]|\(?\d{1,3}[.)]|\(?[a-z][.)])\s+/;

function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Groups positioned text runs into lines, then lines into paragraphs and headings. */
export function layoutPage(runs: TextRun[], bodySizeHint?: number): PageLayout {
  const clean = runs.filter((r) => r.str.length > 0);
  const charCount = clean.reduce((n, r) => n + r.str.trim().length, 0);
  if (clean.length === 0) return { blocks: [], charCount: 0 };
  // 1. Lines: runs whose baselines sit within 40% of the font size of each other.
  const sorted = [...clean].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: Line[] = [];
  for (const r of sorted) {
    const line = lines.find((l) => Math.abs(l.y - r.y) <= Math.max(2, Math.min(l.size, r.size) * 0.4));
    if (line) {
      line.runs.push(r);
      line.size = Math.max(line.size, r.size);
    } else {
      lines.push({ y: r.y, x: r.x, size: r.size, runs: [r] });
    }
  }
  lines.sort((a, b) => a.y - b.y);
  for (const l of lines) {
    l.runs.sort((a, b) => a.x - b.x);
    l.x = l.runs[0].x;
  }
  const body = bodySizeHint || median(clean.flatMap((r) => Array(Math.max(1, r.str.length)).fill(r.size)));
  const gaps = lines.slice(1).map((l, i) => l.y - lines[i].y).filter((g) => g > 0);
  const normalGap = median(gaps.filter((g) => g < body * 2.5)) || body * 1.2;
  const leftEdge = median(lines.map((l) => l.x));

  // 2. Text of each line, with a space wherever runs are visibly apart.
  const lineRuns = (l: Line) => {
    const out: Array<{ text: string; bold: boolean; italic: boolean; size: number }> = [];
    let prevEnd: number | null = null;
    for (const r of l.runs) {
      let text = r.str;
      if (prevEnd !== null && r.x - prevEnd > r.size * 0.2 && !/^\s/.test(text) && out.length && !/\s$/.test(out[out.length - 1].text)) text = ` ${text}`;
      const last = out[out.length - 1];
      if (last && last.bold === r.bold && last.italic === r.italic && Math.abs(last.size - r.size) < 0.5) last.text += text;
      else out.push({ text, bold: r.bold, italic: r.italic, size: r.size });
      prevEnd = r.x + r.width;
    }
    return out;
  };

  // 3. Paragraphs: break on a larger gap, a change of size, an indent or a bullet.
  const blocks: Block[] = [];
  let cur: Block | null = null;
  let prev: Line | null = null;
  for (const l of lines) {
    const runsOfLine = lineRuns(l);
    const text = runsOfLine.map((r) => r.text).join('');
    if (!text.trim()) continue;
    const isBullet = BULLET_RE.test(text);
    const allBold = runsOfLine.every((r) => r.bold || !r.text.trim());
    const ratio = l.size / body;
    const kind: Block['kind'] = ratio >= 1.6 ? 'heading1' : ratio >= 1.2 || (allBold && text.length < 90 && !/[.:;,]$/.test(text.trim())) ? 'heading2' : isBullet ? 'bullet' : 'paragraph';
    const gap = prev ? l.y - prev.y : 0;
    const startsNew =
      !cur ||
      kind !== 'paragraph' ||
      cur.kind !== 'paragraph' ||
      gap > normalGap * 1.45 ||
      Math.abs(l.size - (prev?.size ?? l.size)) > 1 ||
      l.x - leftEdge > body * 1.5;
    if (startsNew || (cur && cur.kind.startsWith('heading') && kind.startsWith('heading') && gap > normalGap * 1.45)) {
      if (cur && cur.kind.startsWith('heading') && kind === cur.kind && prev && gap <= normalGap * 1.45) {
        // a heading that wraps onto two lines
        appendRuns(cur, runsOfLine);
      } else {
        cur = { kind, runs: isBullet ? stripBullet(runsOfLine) : runsOfLine };
        blocks.push(cur);
      }
    } else {
      appendRuns(cur!, runsOfLine);
    }
    prev = l;
  }
  return { blocks, charCount };
}

function appendRuns(block: Block, runs: Block['runs']) {
  const last = block.runs[block.runs.length - 1];
  if (last) {
    if (/-$/.test(last.text) && /^\p{Ll}/u.test(runs[0]?.text ?? '')) last.text = last.text.slice(0, -1);
    else if (!/\s$/.test(last.text)) runs = [{ ...runs[0], text: ` ${runs[0].text}` }, ...runs.slice(1)];
  }
  for (const r of runs) {
    const tail = block.runs[block.runs.length - 1];
    if (tail && tail.bold === r.bold && tail.italic === r.italic && Math.abs(tail.size - r.size) < 0.5) tail.text += r.text;
    else block.runs.push({ ...r });
  }
}

function stripBullet(runs: Block['runs']): Block['runs'] {
  if (!runs.length) return runs;
  return [{ ...runs[0], text: runs[0].text.replace(BULLET_RE, '') }, ...runs.slice(1)];
}

/** Reads every page's text with positions and font styles. */
export async function extractPdfLayout(doc: PDFDocumentProxy, onPage?: (i: number, n: number) => void): Promise<Array<PageLayout & { width: number; height: number }>> {
  const pages: Array<PageLayout & { width: number; height: number }> = [];
  for (let i = 1; i <= doc.numPages; i++) {
    onPage?.(i, doc.numPages);
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const fontNames = new Map<string, string>();
    try {
      await page.getOperatorList();
      for (const item of content.items as Array<{ fontName?: string }>) {
        if (item.fontName && !fontNames.has(item.fontName)) {
          const font = page.commonObjs.has(item.fontName) ? (page.commonObjs.get(item.fontName) as { name?: string }) : null;
          fontNames.set(item.fontName, font?.name ?? '');
        }
      }
    } catch {
      // Font names are only used to spot bold and italic text.
    }
    const runs: TextRun[] = [];
    for (const raw of content.items as Array<{ str?: string; transform?: number[]; width?: number; fontName?: string }>) {
      if (typeof raw.str !== 'string' || !raw.transform) continue;
      const [a, b, , d, e, f] = raw.transform;
      const size = Math.hypot(a, b) || Math.abs(d) || 10;
      const family = `${fontNames.get(raw.fontName ?? '') ?? ''} ${(content.styles as Record<string, { fontFamily?: string }>)[raw.fontName ?? '']?.fontFamily ?? ''}`;
      runs.push({
        str: raw.str,
        x: e,
        y: vp.height - f,
        width: raw.width ?? raw.str.length * size * 0.5,
        size: Math.round(size * 10) / 10,
        bold: /bold|black|heavy|semibold|demi/i.test(family),
        italic: /italic|oblique/i.test(family)
      });
    }
    pages.push({ ...layoutPage(runs), width: vp.width, height: vp.height });
    page.cleanup();
  }
  return pages;
}

export async function buildDocx(pages: PageLayout[], title: string): Promise<Uint8Array> {
  const docx = await import('docx');
  const { Document, Packer, Paragraph, TextRun: Run, HeadingLevel, PageBreak } = docx;
  const children: InstanceType<typeof Paragraph>[] = [];
  pages.forEach((page, pi) => {
    page.blocks.forEach((block, bi) => {
      const runs = block.runs.map(
        (r) => new Run({ text: r.text, bold: r.bold || undefined, italics: r.italic || undefined, size: block.kind === 'paragraph' || block.kind === 'bullet' ? Math.round(Math.min(Math.max(r.size, 8), 28) * 2) : undefined })
      );
      if (pi > 0 && bi === 0) runs.unshift(new Run({ children: [new PageBreak()] }));
      children.push(
        new Paragraph({
          children: runs,
          heading: block.kind === 'heading1' ? HeadingLevel.HEADING_1 : block.kind === 'heading2' ? HeadingLevel.HEADING_2 : undefined,
          bullet: block.kind === 'bullet' ? { level: 0 } : undefined,
          spacing: { after: 120 }
        })
      );
    });
  });
  if (children.length === 0) children.push(new Paragraph({ children: [new Run('')] }));
  const doc = new Document({
    creator: 'fizzbox.',
    title,
    styles: { default: { document: { run: { font: 'Calibri' } } } },
    sections: [{ children }]
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
