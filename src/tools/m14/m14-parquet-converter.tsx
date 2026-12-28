import { useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { inferColumnType, readTable, TABLE_FORMATS, writeTable, type Table, type TableFormat } from '../../engines/tabular-io';
import { baseName, Btn, DownloadBtn, Field, FileDrop, formatMb, Notice, Panel, Progress, saveData, useInitialFile } from './m14-kit';
import { TablePreview } from './m14-table-preview';

export default function ParquetConverter({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const [file, setFile] = useState<File | null>(null);
  const [table, setTable] = useState<(Table & { format: TableFormat }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [out, setOut] = useState<TableFormat>('csv');

  const open = async (f: File, sheet?: string) => {
    setBusy(true);
    setError('');
    try {
      const t = await readTable(f, { sheet });
      setFile(f);
      setTable(t);
      setOut(t.format === 'parquet' ? 'csv' : t.format === 'xlsx' ? 'parquet' : 'parquet');
    } catch (err) {
      setError(`${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };
  useInitialFile(initialFile, onClearInitialFile, (f) => void open(f));

  const convert = async () => {
    if (!table || !file) return;
    setBusy(true);
    try {
      const res = await writeTable(table, out);
      saveData(res.data, `${baseName(file.name)}${table.sheet && table.sheetNames && table.sheetNames.length > 1 ? `-${table.sheet}` : ''}.${res.ext}`, res.mime);
    } catch (err) {
      setError(`${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const loadSample = () => {
    const csv = 'order_id,city,mode,weight_kg,shipped_on\n1001,Bengaluru,Road,120.5,2026-11-02\n1002,Chennai,Rail,980,2026-11-03\n1003,Mumbai,Sea,15000,2026-11-05\n1004,Delhi,Air,42.25,2026-11-06\n';
    void open(new File([csv], 'sample-shipments.csv', { type: 'text/csv' }));
  };

  return (
    <div className="space-y-4" data-testid="parquet-converter">
      <Panel title="Table file" actions={<Btn small onClick={loadSample}>Try a sample</Btn>}>
        <FileDrop accept=".parquet,.xlsx,.xlsm,.csv,.tsv,.json,.jsonl,.ndjson" onFiles={(f) => void open(f[0])} label="Open Parquet, Excel, CSV or JSON" hint="Opened on this device. Nothing is uploaded." testId="pq-pick" />
        {busy && <Progress value={null} label="Working" />}
        {error && <Notice tone="error">{error}</Notice>}
      </Panel>
      {table && file && (
        <Panel
          title={`${file.name}: ${table.rows.length.toLocaleString()} rows × ${table.columns.length} columns`}
          actions={
            <>
              <Field label="Save as" htmlFor="pq-out">
                <select id="pq-out" className="fz-select" value={out} onChange={(e) => setOut(e.target.value as TableFormat)}>
                  {TABLE_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              </Field>
              <DownloadBtn testId="pq-download" disabled={busy} onClick={() => void convert()}>Convert</DownloadBtn>
            </>
          }
        >
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="fz-chip">Read as <strong>{TABLE_FORMATS.find((f) => f.id === table.format)?.label}</strong></span>
            <span className="fz-chip">{formatMb(file.size)}</span>
            {table.sheetNames && table.sheetNames.length > 1 && (
              <label className="fz-chip">
                Sheet
                <select className="bg-transparent font-bold" value={table.sheet} onChange={(e) => void open(file, e.target.value)} aria-label="Sheet">
                  {table.sheetNames.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
            )}
            {table.note && <span className="fz-chip">{table.note}</span>}
          </div>
          <details className="text-xs">
            <summary className="cursor-pointer font-bold">Columns and types</summary>
            <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1 font-mono-fz">
              {table.columns.map((c, i) => (
                <li key={c}>
                  {c}: <span className="text-[var(--ink-muted)]">{inferColumnType(table.rows.map((r) => r[i] ?? null)).toLowerCase()}</span>
                </li>
              ))}
            </ul>
          </details>
          <TablePreview columns={table.columns} rows={table.rows} testId="pq-preview" />
        </Panel>
      )}
    </div>
  );
}
