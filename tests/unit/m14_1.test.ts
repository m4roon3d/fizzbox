// @vitest-environment node
// Node environment: jsdom's typed arrays come from another realm, which the Parquet writer rejects.
import { describe, expect, it } from 'vitest';
import TOOLS from '../../src/tools/m14/batch-m14-1';
import m141Locale from '../../src/i18n/tools/m14_1.json';
import {
  chunksToCues,
  detectFormat,
  fixCues,
  formatTimestamp,
  parseOffset,
  parseSubtitles,
  parseTimestamp,
  serializeSubtitles,
  shiftCues,
  stretchCues,
  syncTwoPoints
} from '../../src/engines/subtitles';
import { computeGst, computeIncomeTax, slabTax, TAX_YEARS, type IncomeInput } from '../../src/engines/india-tax';
import { buildUpiLink, isValidVpa, parseUpiLink, validateUpi } from '../../src/engines/upi';
import {
  formatFromName,
  inferColumnType,
  parseDelimited,
  parseJsonLines,
  parseJsonTable,
  readParquet,
  readXlsx,
  writeDelimited,
  writeParquet,
  writeTable,
  writeXlsx
} from '../../src/engines/tabular-io';
import { layoutPage, buildDocx, type TextRun } from '../../src/engines/pdf-to-docx';
import { tidyOcrText } from '../../src/engines/ocr';
import { tableNameFor, quoteIdent } from '../../src/engines/sql-files';
import { detectBytes, matchToolsForFile } from '../../src/state/file-handoff';
import { DIAGRAM_TEMPLATES } from '../../src/engines/diagram';

describe('M14.1 catalog', () => {
  it('registers 12 tools with English names and descriptions', () => {
    expect(TOOLS).toHaveLength(12);
    for (const t of TOOLS) {
      const meta = (m141Locale as Record<string, { name: string; shortDesc: string }>)[t.slug];
      expect(meta?.name, t.slug).toBeTruthy();
      expect(meta?.shortDesc.length, t.slug).toBeGreaterThan(30);
      expect(t.milestone).toBe('M14.1');
    }
  });
});

const SRT = `1
00:00:01,000 --> 00:00:02,500
Hello

2
00:00:02,000 --> 00:00:04,000
<i>World</i>

3
00:00:05,000 --> 00:00:05,200


4
00:00:06,000 --> 00:00:07,000
Last line
`;

describe('subtitles', () => {
  it('parses and formats timestamps', () => {
    expect(parseTimestamp('01:02:03,456')).toBe(3723456);
    expect(parseTimestamp('02:03.5')).toBe(123500);
    expect(formatTimestamp(3723456, 'srt')).toBe('01:02:03,456');
    expect(formatTimestamp(3723456, 'vtt')).toBe('01:02:03.456');
    expect(parseOffset('-1.5')).toBe(-1500);
    expect(parseOffset('750ms')).toBe(750);
    expect(parseOffset('+00:00:02,000')).toBe(2000);
    expect(parseOffset('abc')).toBeNull();
  });
  it('reads SRT and writes VTT and back', () => {
    const { cues, format } = parseSubtitles(SRT);
    expect(format).toBe('srt');
    expect(cues).toHaveLength(4);
    const vtt = serializeSubtitles(cues, 'vtt');
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(detectFormat(vtt)).toBe('vtt');
    const again = parseSubtitles(vtt).cues;
    expect(again.map((c) => c.start)).toEqual(cues.map((c) => c.start));
    const srt = serializeSubtitles(again, 'srt');
    expect(srt).toContain('2\n00:00:02,000 --> 00:00:04,000\n<i>World</i>');
  });
  it('shifts, stretches and two-point syncs', () => {
    const { cues } = parseSubtitles(SRT);
    expect(shiftCues(cues, 1000)[0].start).toBe(2000);
    expect(shiftCues(cues, -1500)[0]).toMatchObject({ start: 0, end: 1000 });
    expect(Math.round(stretchCues(cues, 25, 23.976)[3].start)).toBe(Math.round(6000 * (25 / 23.976)));
    const synced = syncTwoPoints(cues, 2000, 12000);
    expect(synced[0].start).toBe(2000);
    expect(synced[3].start).toBe(12000);
  });
  it('fixes overlaps, empties and short cues', () => {
    const { cues } = parseSubtitles(SRT);
    const { cues: fixed, changes } = fixCues(cues, { removeEmpty: true, fixOverlaps: true, stripTags: true, minDurationMs: 1000, gapMs: 0 });
    expect(fixed).toHaveLength(3);
    expect(fixed[0].end).toBeLessThanOrEqual(fixed[1].start);
    expect(fixed[1].text).toBe('World');
    expect(changes.length).toBeGreaterThan(1);
  });
  it('turns Whisper chunks into cues', () => {
    const cues = chunksToCues([{ text: ' Hi there', timestamp: [0, 1.2] }, { text: 'Bye', timestamp: [1.5, null] }], 3);
    expect(cues).toEqual([
      { start: 0, end: 1200, text: 'Hi there' },
      { start: 1500, end: 3000, text: 'Bye' }
    ]);
  });
});

const base: IncomeInput = {
  salary: 0,
  otherIncome: 0,
  ageGroup: 'below60',
  isSalaried: true,
  employerNps: 0,
  hraExempt: 0,
  sec80C: 0,
  sec80D: 0,
  sec80CCD1B: 0,
  homeLoanInterest: 0,
  otherDeductions: 0
};
const rules = TAX_YEARS[0];

describe('India income tax (tax year 2026-27)', () => {
  it('labels the year it applies to', () => {
    expect(rules.id).toBe('2026-27');
    expect(rules.label).toContain('2026-27');
  });
  it('new regime: no tax up to 12.75 lakh salary (75k standard deduction + 87A rebate)', () => {
    expect(computeIncomeTax({ ...base, salary: 1_275_000 }, 'new', rules).totalTax).toBe(0);
  });
  it('new regime: marginal relief just above 12 lakh taxable', () => {
    const r = computeIncomeTax({ ...base, salary: 1_285_000 }, 'new', rules); // taxable 12.1 lakh
    expect(r.taxableIncome).toBe(1_210_000);
    // slab tax 61,500 is capped at the 10,000 earned above 12 lakh, plus 4% cess
    expect(r.slabTax).toBe(61_500);
    expect(r.rebate).toBe(51_500);
    expect(r.totalTax).toBe(10_400);
  });
  it('new regime: 15 lakh salary', () => {
    const r = computeIncomeTax({ ...base, salary: 1_500_000 }, 'new', rules); // taxable 14.25 lakh
    // 20,000 + 40,000 + 15% of 2.25 lakh = 93,750; + 4% cess = 97,500
    expect(r.slabTax).toBe(93_750);
    expect(r.totalTax).toBe(97_500);
  });
  it('old regime with 80C and 80D for 15 lakh salary', () => {
    const r = computeIncomeTax({ ...base, salary: 1_500_000, sec80C: 200_000, sec80D: 25_000 }, 'old', rules);
    // 15L - 50k SD - 1.5L (80C cap) - 25k = 12.75L; 12,500 + 1,00,000 + 30% of 2.75L = 1,95,000; +4% = 2,02,800
    expect(r.taxableIncome).toBe(1_275_000);
    expect(r.totalTax).toBe(202_800);
  });
  it('old regime: 87A rebate up to 5 lakh, senior exemption at 3 lakh', () => {
    expect(computeIncomeTax({ ...base, salary: 550_000 }, 'old', rules).totalTax).toBe(0);
    expect(slabTax(300_000, [{ upTo: 300_000, rate: 0 }, { upTo: Infinity, rate: 0.05 }]).tax).toBe(0);
    const senior = computeIncomeTax({ ...base, isSalaried: false, otherIncome: 600_000, ageGroup: '60to79' }, 'old', rules);
    expect(senior.slabTax).toBe(10_000 + 20_000);
  });
  it('surcharge at 10% above 50 lakh with marginal relief', () => {
    const r = computeIncomeTax({ ...base, isSalaried: false, otherIncome: 5_010_000 }, 'new', rules);
    const atThreshold = computeIncomeTax({ ...base, isSalaried: false, otherIncome: 5_000_000 }, 'new', rules);
    // Earning 10,000 more may not cost more than 10,000 (plus cess on it)
    expect(r.totalTax - atThreshold.totalTax).toBeLessThanOrEqual(10_400 + 10);
    expect(r.surcharge).toBeGreaterThan(0);
  });
});

describe('GST', () => {
  it('adds 18% and splits CGST/SGST', () => {
    expect(computeGst(1000, 18, 'add', false)).toEqual({ base: 1000, gst: 180, total: 1180, cgst: 90, sgst: 90, igst: 0 });
  });
  it('removes GST from an inclusive price and uses IGST across states', () => {
    const r = computeGst(1050, 5, 'remove', true);
    expect(r.base).toBe(1000);
    expect(r.igst).toBe(50);
    expect(r.cgst).toBe(0);
  });
});

describe('UPI QR links', () => {
  it('validates UPI IDs', () => {
    expect(isValidVpa('shop.name@okaxis')).toBe(true);
    expect(isValidVpa('no-at-sign')).toBe(false);
    expect(validateUpi({ vpa: 'a@b', name: '' })).toHaveLength(2);
  });
  it('builds and parses a link with amount and note', () => {
    const link = buildUpiLink({ vpa: 'ramu@oksbi', name: 'Ramu Stores', amount: 250, note: 'Order 42' });
    expect(link).toBe('upi://pay?pa=ramu%40oksbi&pn=Ramu%20Stores&am=250.00&cu=INR&tn=Order%2042');
    expect(parseUpiLink(link)).toMatchObject({ vpa: 'ramu@oksbi', name: 'Ramu Stores', amount: 250, note: 'Order 42' });
  });
});

describe('tables: CSV, JSON, Excel, Parquet', () => {
  const csv = 'id,name,price,ok,when\n1,Tea,12.5,true,2026-01-01\n2,"Coffee, hot",20,false,\n';
  it('detects formats', () => {
    expect(formatFromName('a.parquet')).toBe('parquet');
    expect(formatFromName('x.bin', new Uint8Array([0x50, 0x41, 0x52, 0x31]))).toBe('parquet');
    expect(formatFromName('b.XLSX')).toBe('xlsx');
    expect(formatFromName('c.ndjson')).toBe('jsonl');
  });
  it('reads CSV with types and writes it back', () => {
    const t = parseDelimited(csv);
    expect(t.columns).toEqual(['id', 'name', 'price', 'ok', 'when']);
    expect(t.rows[0]).toEqual([1, 'Tea', 12.5, true, '2026-01-01']);
    expect(t.rows[1][4]).toBeNull();
    expect(inferColumnType(t.rows.map((r) => r[0]))).toBe('INT64');
    expect(inferColumnType(t.rows.map((r) => r[2]))).toBe('DOUBLE');
    expect(writeDelimited(t)).toContain('"Coffee, hot"');
  });
  it('reads JSON arrays, wrapped arrays and JSON Lines', () => {
    expect(parseJsonTable('[{"a":1},{"b":{"c":2}}]')).toEqual({ columns: ['a', 'b'], rows: [[1, null], [null, '{"c":2}']] });
    expect(parseJsonTable('{"rows":[{"x":1}]}').rows).toEqual([[1]]);
    expect(parseJsonLines('{"x":1}\n{"x":2}\n').rows).toEqual([[1], [2]]);
  });
  it('round-trips Parquet', async () => {
    const t = parseDelimited(csv);
    const bytes = await writeParquet(t);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('PAR1');
    const back = await readParquet(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    expect(back.columns).toEqual(t.columns);
    expect(back.rows[0]).toEqual([1, 'Tea', 12.5, true, '2026-01-01']);
    expect(back.rows[1][1]).toBe('Coffee, hot');
  });
  it('round-trips Excel', async () => {
    const t = parseDelimited(csv);
    const bytes = await writeXlsx(t, 'Menu');
    const back = await readXlsx(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    expect(back.sheet).toBe('Menu');
    expect(back.columns).toEqual(t.columns);
    expect(back.rows[0].slice(0, 4)).toEqual([1, 'Tea', 12.5, true]);
  });
  it('writes JSON and JSON Lines', async () => {
    const t = parseDelimited('a,b\n1,x\n');
    expect((await writeTable(t, 'json')).data).toContain('"a": 1');
    expect((await writeTable(t, 'jsonl')).data).toBe('{"a":1,"b":"x"}\n');
  });
});

describe('PDF to Word layout', () => {
  const run = (str: string, x: number, y: number, size = 11, bold = false): TextRun => ({ str, x, y, width: str.length * size * 0.5, size, bold, italic: false });
  it('finds headings, paragraphs and bullets', () => {
    const page = layoutPage([
      run('Quarterly report', 72, 60, 22, true),
      run('Freight costs fell this quarter as more loads', 72, 110),
      run('moved by rail.', 72, 124),
      run('Next steps', 72, 170, 14, true),
      run('• Renew the carrier contracts', 72, 200),
      run('• Review lane rates', 72, 214),
      run('A new paragraph after a gap.', 72, 260)
    ]);
    expect(page.blocks.map((b) => b.kind)).toEqual(['heading1', 'paragraph', 'heading2', 'bullet', 'bullet', 'paragraph']);
    expect(page.blocks[1].runs.map((r) => r.text).join('')).toBe('Freight costs fell this quarter as more loads moved by rail.');
    expect(page.blocks[3].runs[0].text).toBe('Renew the carrier contracts');
  });
  it('joins words split by a hyphen at the end of a line', () => {
    const page = layoutPage([run('This is a trans-', 72, 100), run('portation note.', 72, 114)]);
    expect(page.blocks[0].runs.map((r) => r.text).join('')).toBe('This is a transportation note.');
  });
  it('writes a .docx file', async () => {
    const page = layoutPage([run('Title', 72, 60, 22, true), run('Body text here.', 72, 110)]);
    const bytes = await buildDocx([page, page], 'test');
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes.byteLength).toBeGreaterThan(2000);
  });
});

describe('OCR helpers', () => {
  it('joins broken lines into paragraphs', () => {
    expect(tidyOcrText('The quick brown\nfox jumps over the lazy\ndog.\n\nSecond para-\ngraph here.')).toBe(
      'The quick brown fox jumps over the lazy dog.\n\nSecond paragraph here.'
    );
  });
});

describe('SQL on files helpers', () => {
  it('makes safe, unique table names', () => {
    const taken = new Set(['sales']);
    expect(tableNameFor('Sales.csv', taken)).toBe('sales_2');
    expect(tableNameFor('2026 orders (final).xlsx', new Set())).toBe('t_2026_orders_final');
    expect(tableNameFor('select.csv', new Set())).toBe('select_data');
    expect(quoteIdent('a"b')).toBe('"a""b"');
  });
});

describe('file routing for the new formats', () => {
  it('sends HEIC photos and Parquet files to the new tools', () => {
    const heic = new Uint8Array([0, 0, 0, 0x18, ...'ftypheic'.split('').map((c) => c.charCodeAt(0)), 0, 0, 0, 0]);
    const d = detectBytes(heic, { name: 'IMG_0001.HEIC' });
    expect(d.kind).toBe('heic');
    expect(matchToolsForFile(d, [...TOOLS])[0].slug).toBe('heic-to-jpg');
    const pq = detectBytes(new Uint8Array([0x50, 0x41, 0x52, 0x31, 1, 2]), { name: 'data.parquet' });
    expect(pq.kind).toBe('parquet');
    expect(matchToolsForFile(pq, [...TOOLS]).map((m) => m.slug)).toContain('sql-on-files');
    expect(detectBytes(new TextEncoder().encode('1\n00:00:01,000 --> 00:00:02,000\nHi\n'), { name: 'a.srt' }).mime).toBe('application/x-subrip');
  });
});

describe('diagram templates', () => {
  it('has a template for each diagram kind', () => {
    expect(DIAGRAM_TEMPLATES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(DIAGRAM_TEMPLATES.map((t) => t.id)).size).toBe(DIAGRAM_TEMPLATES.length);
  });
});
