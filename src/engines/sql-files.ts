// SQL on your files with DuckDB in the browser (core build only: no extension is ever downloaded).
// CSV and TSV are read by DuckDB itself; JSON, Excel and Parquet are read with fizzbox.'s own readers
// and handed to DuckDB as Arrow tables.
import type { AsyncDuckDB, AsyncDuckDBConnection } from '@duckdb/duckdb-wasm';
import { engineUrl } from './engine-assets';
import { formatFromName, inferColumnType, readTable, type Cell, type Table } from './tabular-io';

let dbPromise: Promise<{ db: AsyncDuckDB; conn: AsyncDuckDBConnection }> | null = null;

export function getDuckDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const duckdb = await import('@duckdb/duckdb-wasm');
      const worker = new Worker(engineUrl('duckdb/duckdb-browser-eh.worker.js'));
      const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
      await db.instantiate(engineUrl('duckdb/duckdb-eh.wasm'));
      const conn = await db.connect();
      await conn.query('SET autoinstall_known_extensions = false');
      await conn.query('SET autoload_known_extensions = false');
      return { db, conn };
    })();
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

export function tableNameFor(fileName: string, taken: Set<string>): string {
  let base = fileName
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!base || /^\d/.test(base)) base = `t_${base || 'data'}`;
  const reserved = new Set(['select', 'from', 'where', 'table', 'order', 'group', 'join', 'user', 'limit', 'values', 'index']);
  if (reserved.has(base)) base = `${base}_data`;
  let name = base;
  for (let i = 2; taken.has(name); i++) name = `${base}_${i}`;
  return name;
}

export const quoteIdent = (s: string) => `"${s.replace(/"/g, '""')}"`;

export async function tableToArrow(t: Table) {
  const arrow = await import('apache-arrow');
  const vectors: Record<string, unknown> = {};
  t.columns.forEach((name, i) => {
    const values = t.rows.map((r) => r[i] ?? null);
    const kind = inferColumnType(values);
    if (kind === 'INT64') {
      vectors[name] = arrow.vectorFromArray(values.map((v) => (v === null ? null : BigInt(v as number | bigint))), new arrow.Int64());
    } else if (kind === 'DOUBLE') {
      vectors[name] = arrow.vectorFromArray(values as Array<number | null>, new arrow.Float64());
    } else if (kind === 'BOOLEAN') {
      vectors[name] = arrow.vectorFromArray(values as Array<boolean | null>, new arrow.Bool());
    } else if (kind === 'TIMESTAMP') {
      vectors[name] = arrow.vectorFromArray(values.map((v) => (v instanceof Date ? v.getTime() : null)), new arrow.TimestampMillisecond());
    } else {
      vectors[name] = arrow.vectorFromArray(
        values.map((v) => (v === null ? null : v instanceof Date ? v.toISOString() : String(v))),
        new arrow.Utf8()
      );
    }
  });
  return new arrow.Table(vectors as never);
}

/** Arrow IPC stream bytes for a table: what DuckDB's insertArrowFromIPCStream takes. */
export async function tableToIpc(t: Table): Promise<Uint8Array> {
  const arrow = await import('apache-arrow');
  return arrow.tableToIPC(await tableToArrow(t), 'stream');
}

export interface LoadedTable {
  name: string;
  file: string;
  rows: number;
  columns: Array<{ name: string; type: string }>;
}

export async function loadFileAsTable(file: File, taken: Set<string>): Promise<LoadedTable> {
  const { db, conn } = await getDuckDb();
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const format = formatFromName(file.name, head);
  if (!format) throw new Error(`fizzbox. can't read ${file.name}. Use CSV, TSV, JSON, Excel or Parquet.`);
  const name = tableNameFor(file.name, taken);
  if (format === 'csv' || format === 'tsv') {
    const path = `fz_${Date.now()}_${Math.random().toString(36).slice(2)}.${format}`;
    const { DuckDBDataProtocol } = await import('@duckdb/duckdb-wasm');
    await db.registerFileHandle(path, file, DuckDBDataProtocol.BROWSER_FILEREADER, true);
    await conn.query(
      `CREATE OR REPLACE TABLE ${quoteIdent(name)} AS SELECT * FROM read_csv_auto('${path}'${format === 'tsv' ? ", delim='\\t'" : ''}, sample_size=20000)`
    );
  } else {
    const t = await readTable(file);
    await conn.query(`DROP TABLE IF EXISTS ${quoteIdent(name)}`);
    await conn.insertArrowFromIPCStream(await tableToIpc(t), { name, create: true });
  }
  return describeTable(name, file.name);
}

export async function describeTable(name: string, fileName: string): Promise<LoadedTable> {
  const { conn } = await getDuckDb();
  const cols = await conn.query(`DESCRIBE ${quoteIdent(name)}`);
  const count = await conn.query(`SELECT count(*)::BIGINT AS n FROM ${quoteIdent(name)}`);
  const n = Number((count.toArray()[0] as { n: bigint }).n);
  return {
    name,
    file: fileName,
    rows: n,
    columns: cols.toArray().map((r) => {
      const row = r as { column_name: string; column_type: string };
      return { name: String(row.column_name), type: String(row.column_type) };
    })
  };
}

export async function dropTable(name: string): Promise<void> {
  const { conn } = await getDuckDb();
  await conn.query(`DROP TABLE IF EXISTS ${quoteIdent(name)}`);
}

export interface QueryResult {
  columns: string[];
  types: string[];
  rows: Cell[][];
  ms: number;
}

/** Runs SQL and returns plain rows (numbers, strings, booleans, Dates, null). */
export async function runSql(sql: string): Promise<QueryResult> {
  const { conn } = await getDuckDb();
  const arrow = await import('apache-arrow');
  const t0 = performance.now();
  const res = await conn.query(sql);
  const ms = performance.now() - t0;
  const fields = res.schema.fields;
  const convert = fields.map((f) => {
    const type = f.type;
    if (arrow.DataType.isTimestamp(type) || arrow.DataType.isDate(type)) return (v: unknown) => (v === null || v === undefined ? null : new Date(Number(v)));
    if (arrow.DataType.isDecimal(type)) {
      const scale = (type as unknown as { scale: number }).scale;
      return (v: unknown) => (v === null || v === undefined ? null : decimalToNumber(v, scale));
    }
    if (arrow.DataType.isInt(type)) return (v: unknown) => (typeof v === 'bigint' ? (Number.isSafeInteger(Number(v)) ? Number(v) : v) : (v as Cell));
    if (arrow.DataType.isBool(type) || arrow.DataType.isFloat(type) || arrow.DataType.isUtf8(type)) return (v: unknown) => (v === undefined ? null : (v as Cell));
    return (v: unknown) => (v === null || v === undefined ? null : typeof v === 'object' || typeof v === 'bigint' ? String(v) : (v as Cell));
  });
  const cols = fields.map((f) => res.getChild(f.name));
  const rows: Cell[][] = [];
  for (let i = 0; i < res.numRows; i++) rows.push(cols.map((c, j) => convert[j](c?.get(i) ?? null)));
  return { columns: fields.map((f) => f.name), types: fields.map((f) => String(f.type)), rows, ms };
}

function decimalToNumber(v: unknown, scale: number): number | string {
  // Arrow JS gives decimals as a 128-bit integer array; its toString() prints the unscaled value.
  const raw = String(v);
  if (!/^-?\d+$/.test(raw)) return raw;
  const neg = raw.startsWith('-');
  const digits = (neg ? raw.slice(1) : raw).padStart(scale + 1, '0');
  const text = scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits;
  const n = Number((neg ? '-' : '') + text);
  return Number.isFinite(n) && Math.abs(n) < 2 ** 53 ? n : (neg ? '-' : '') + text;
}
