// Read and write tables in CSV, TSV, JSON, JSON Lines, Excel (.xlsx) and Parquet, all in the browser.
import Papa from 'papaparse';

export type TableFormat = 'csv' | 'tsv' | 'json' | 'jsonl' | 'xlsx' | 'parquet';

export type Cell = string | number | boolean | null | Date | bigint;

export interface Table {
  columns: string[];
  rows: Cell[][];
  sheetNames?: string[]; // Excel only
  sheet?: string;
  note?: string;
}

export const TABLE_FORMATS: Array<{ id: TableFormat; label: string; ext: string; mime: string }> = [
  { id: 'csv', label: 'CSV', ext: 'csv', mime: 'text/csv' },
  { id: 'tsv', label: 'TSV', ext: 'tsv', mime: 'text/tab-separated-values' },
  { id: 'json', label: 'JSON', ext: 'json', mime: 'application/json' },
  { id: 'jsonl', label: 'JSON Lines', ext: 'jsonl', mime: 'application/x-ndjson' },
  { id: 'xlsx', label: 'Excel (.xlsx)', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  { id: 'parquet', label: 'Parquet', ext: 'parquet', mime: 'application/vnd.apache.parquet' }
];

export function formatFromName(name: string, bytes?: Uint8Array): TableFormat | null {
  if (bytes && bytes.length >= 4) {
    if (bytes[0] === 0x50 && bytes[1] === 0x41 && bytes[2] === 0x52 && bytes[3] === 0x31) return 'parquet'; // PAR1
    if (bytes[0] === 0x50 && bytes[1] === 0x4b && /\.(xlsx|xlsm)$/i.test(name)) return 'xlsx';
  }
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'csv' || ext === 'txt') return 'csv';
  if (ext === 'tsv' || ext === 'tab') return 'tsv';
  if (ext === 'json') return 'json';
  if (ext === 'jsonl' || ext === 'ndjson') return 'jsonl';
  if (ext === 'xlsx' || ext === 'xlsm') return 'xlsx';
  if (ext === 'parquet' || ext === 'pq') return 'parquet';
  return null;
}

function inferCell(v: string): Cell {
  if (v === '') return null;
  if (/^-?\d+$/.test(v) && v.length < 16 && !/^-?0\d/.test(v)) return parseInt(v, 10);
  if (/^-?\d*\.\d+(e[+-]?\d+)?$/i.test(v) || /^-?\d+\.\d*(e[+-]?\d+)?$/i.test(v)) return parseFloat(v);
  if (/^(true|false)$/i.test(v)) return v.toLowerCase() === 'true';
  return v;
}

export function parseDelimited(text: string, delimiter?: string, inferTypes = true): Table {
  const res = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), {
    delimiter: delimiter ?? '',
    skipEmptyLines: 'greedy'
  });
  const data = res.data as string[][];
  if (data.length === 0) return { columns: [], rows: [] };
  const columns = uniqueNames(data[0].map((h, i) => (h ?? '').trim() || `column_${i + 1}`));
  const rows = data.slice(1).map((r) => columns.map((_, i) => (inferTypes ? inferCell(r[i] ?? '') : (r[i] ?? ''))));
  return { columns, rows };
}

export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const count = seen.get(n) ?? 0;
    seen.set(n, count + 1);
    return count === 0 ? n : `${n}_${count + 1}`;
  });
}

export function objectsToTable(items: unknown[]): Table {
  const columns: string[] = [];
  const index = new Map<string, number>();
  const flat = items.map((it) => (it && typeof it === 'object' && !Array.isArray(it) ? (it as Record<string, unknown>) : { value: it }));
  for (const obj of flat) {
    for (const k of Object.keys(obj)) {
      if (!index.has(k)) {
        index.set(k, columns.length);
        columns.push(k);
      }
    }
  }
  const rows = flat.map((obj) =>
    columns.map((c) => {
      const v = obj[c];
      if (v === undefined || v === null) return null;
      if (typeof v === 'object' && !(v instanceof Date)) return JSON.stringify(v, jsonReplacer);
      return v as Cell;
    })
  );
  return { columns, rows };
}

function jsonReplacer(_k: string, v: unknown) {
  return typeof v === 'bigint' ? (Number.isSafeInteger(Number(v)) ? Number(v) : v.toString()) : v;
}

export function parseJsonTable(text: string): Table {
  const data = JSON.parse(text);
  if (Array.isArray(data)) return objectsToTable(data);
  if (data && typeof data === 'object') {
    // { "rows": [...] } or the first array property
    const arr = Object.values(data).find((v) => Array.isArray(v));
    if (arr) return objectsToTable(arr as unknown[]);
    return objectsToTable([data]);
  }
  return objectsToTable([data]);
}

export function parseJsonLines(text: string): Table {
  const items = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  return objectsToTable(items);
}

export async function readParquet(buffer: ArrayBuffer, maxRows?: number): Promise<Table> {
  const [{ parquetReadObjects, parquetMetadata }, { compressors }] = await Promise.all([
    import('hyparquet'),
    import('hyparquet-compressors')
  ]);
  const meta = parquetMetadata(buffer);
  const total = Number(meta.num_rows);
  const objs = (await parquetReadObjects({ file: buffer, compressors, rowEnd: maxRows ? Math.min(maxRows, total) : undefined })) as Record<string, unknown>[];
  const columns = meta.schema.slice(1).filter((s) => !s.num_children).map((s) => s.name);
  const table = objectsToTable(objs);
  const ordered = columns.every((c) => table.columns.includes(c)) && columns.length === table.columns.length ? columns : table.columns;
  const rows = table.rows.map((r) => ordered.map((c) => r[table.columns.indexOf(c)]));
  return {
    columns: ordered,
    rows: rows.map((r) => r.map((v) => (typeof v === 'bigint' ? (Number.isSafeInteger(Number(v)) ? Number(v) : v) : v))),
    note: maxRows && total > maxRows ? `Showing the first ${maxRows.toLocaleString()} of ${total.toLocaleString()} rows` : undefined
  };
}

export async function readXlsx(buffer: ArrayBuffer, sheetName?: string): Promise<Table> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const sheetNames = wb.worksheets.map((w) => w.name);
  const ws = (sheetName && wb.getWorksheet(sheetName)) || wb.worksheets[0];
  if (!ws) return { columns: [], rows: [], sheetNames };
  const grid: Cell[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const values = (row.values as unknown[]).slice(1);
    grid.push(values.map(excelCellValue));
  });
  if (grid.length === 0) return { columns: [], rows: [], sheetNames, sheet: ws.name };
  const width = Math.max(...grid.map((r) => r.length));
  const columns = uniqueNames(
    Array.from({ length: width }, (_, i) => {
      const h = grid[0][i];
      return h === null || h === undefined || h === '' ? `column_${i + 1}` : String(h instanceof Date ? h.toISOString() : h).trim();
    })
  );
  const rows = grid.slice(1).map((r) => columns.map((_, i) => (r[i] === undefined ? null : r[i])));
  return { columns, rows, sheetNames, sheet: ws.name };
}

function excelCellValue(v: unknown): Cell {
  if (v === undefined || v === null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('result' in o) return excelCellValue(o.result); // formula
    if ('text' in o && typeof o.text === 'string') return o.text; // hyperlink
    if ('richText' in o && Array.isArray(o.richText)) return (o.richText as Array<{ text: string }>).map((t) => t.text).join('');
    if ('error' in o) return String(o.error);
    return JSON.stringify(o);
  }
  return v as Cell;
}

export async function readTable(file: { name: string; arrayBuffer(): Promise<ArrayBuffer> }, opts: { sheet?: string; maxRows?: number } = {}): Promise<Table & { format: TableFormat }> {
  const buffer = await file.arrayBuffer();
  const format = formatFromName(file.name, new Uint8Array(buffer.slice(0, 8)));
  if (!format) throw new Error(`fizzbox. can't read ${file.name}. Use CSV, TSV, JSON, JSON Lines, Excel or Parquet.`);
  if (format === 'parquet') return { ...(await readParquet(buffer, opts.maxRows)), format };
  if (format === 'xlsx') return { ...(await readXlsx(buffer, opts.sheet)), format };
  const text = new TextDecoder().decode(buffer);
  if (format === 'json') return { ...parseJsonTable(text), format };
  if (format === 'jsonl') return { ...parseJsonLines(text), format };
  return { ...parseDelimited(text, format === 'tsv' ? '\t' : undefined), format };
}

function cellToText(v: Cell): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function cellToJson(v: Cell): unknown {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'bigint') return Number.isSafeInteger(Number(v)) ? Number(v) : v.toString();
  return v;
}

export function tableToObjects(t: Table): Record<string, unknown>[] {
  return t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, cellToJson(r[i] ?? null)])));
}

export function writeDelimited(t: Table, delimiter = ','): string {
  return Papa.unparse({ fields: t.columns, data: t.rows.map((r) => r.map(cellToText)) }, { delimiter, newline: '\n' });
}

type ParquetType = 'STRING' | 'DOUBLE' | 'INT64' | 'BOOLEAN' | 'TIMESTAMP';

export function inferColumnType(values: Cell[]): ParquetType {
  let sawNumber = false;
  let allInt = true;
  let sawBool = false;
  let sawDate = false;
  let sawOther = false;
  for (const v of values) {
    if (v === null || v === undefined) continue;
    if (typeof v === 'number') {
      sawNumber = true;
      if (!Number.isInteger(v)) allInt = false;
    } else if (typeof v === 'bigint') sawNumber = true;
    else if (typeof v === 'boolean') sawBool = true;
    else if (v instanceof Date) sawDate = true;
    else sawOther = true;
  }
  const kinds = [sawNumber, sawBool, sawDate, sawOther].filter(Boolean).length;
  if (kinds !== 1) return 'STRING';
  if (sawNumber) return allInt ? 'INT64' : 'DOUBLE';
  if (sawBool) return 'BOOLEAN';
  if (sawDate) return 'TIMESTAMP';
  return 'STRING';
}

export async function writeParquet(t: Table): Promise<Uint8Array> {
  const { parquetWriteBuffer } = await import('hyparquet-writer');
  const columnData = t.columns.map((name, i) => {
    const raw = t.rows.map((r) => r[i] ?? null);
    const type = inferColumnType(raw);
    const data = raw.map((v) => {
      if (v === null) return null;
      if (type === 'INT64') return typeof v === 'bigint' ? v : BigInt(v as number);
      if (type === 'STRING') return cellToText(v);
      return v;
    });
    return { name, data, type };
  });
  return new Uint8Array(parquetWriteBuffer({ columnData } as Parameters<typeof parquetWriteBuffer>[0]));
}

export async function writeXlsx(t: Table, sheetName = 'Sheet1'): Promise<Uint8Array> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'fizzbox.';
  const ws = wb.addWorksheet(sheetName.slice(0, 31) || 'Sheet1');
  ws.addRow(t.columns);
  ws.getRow(1).font = { bold: true };
  for (const r of t.rows) ws.addRow(r.map((v) => (typeof v === 'bigint' ? (Number.isSafeInteger(Number(v)) ? Number(v) : v.toString()) : v)));
  ws.columns.forEach((col, i) => {
    const lens = [t.columns[i]?.length ?? 8, ...t.rows.slice(0, 200).map((r) => cellToText(r[i] ?? null).length)];
    col.width = Math.min(60, Math.max(8, ...lens) + 2);
  });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

export async function writeTable(t: Table, format: TableFormat): Promise<{ data: Uint8Array | string; mime: string; ext: string }> {
  const meta = TABLE_FORMATS.find((f) => f.id === format)!;
  switch (format) {
    case 'csv':
      return { data: writeDelimited(t, ','), mime: meta.mime, ext: meta.ext };
    case 'tsv':
      return { data: writeDelimited(t, '\t'), mime: meta.mime, ext: meta.ext };
    case 'json':
      return { data: JSON.stringify(tableToObjects(t), null, 2), mime: meta.mime, ext: meta.ext };
    case 'jsonl':
      return { data: tableToObjects(t).map((o) => JSON.stringify(o)).join('\n') + '\n', mime: meta.mime, ext: meta.ext };
    case 'xlsx':
      return { data: await writeXlsx(t, t.sheet), mime: meta.mime, ext: meta.ext };
    case 'parquet':
      return { data: await writeParquet(t), mime: meta.mime, ext: meta.ext };
  }
}
