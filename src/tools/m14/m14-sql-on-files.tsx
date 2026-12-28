import { useCallback, useEffect, useRef, useState } from 'react';
import { Database, Play, Trash2 } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { describeTable, dropTable, getDuckDb, loadFileAsTable, quoteIdent, runSql, type LoadedTable, type QueryResult } from '../../engines/sql-files';
import { TABLE_FORMATS, writeTable, type TableFormat } from '../../engines/tabular-io';
import { Btn, DownloadBtn, FileDrop, Notice, Panel, Progress, saveData, useInitialFile } from './m14-kit';
import { TablePreview } from './m14-table-preview';

const SAMPLE_SHIPMENTS = `shipment_id,carrier_id,origin,destination,mode,weight_kg,cost_inr,shipped_on,delivered_on
S-1001,C1,Bengaluru,Chennai,Road,1200,18500,2026-11-02,2026-11-04
S-1002,C2,Bengaluru,Mumbai,Rail,8400,52000,2026-11-03,2026-11-08
S-1003,C1,Pune,Delhi,Road,950,21000,2026-11-03,2026-11-07
S-1004,C3,Chennai,Singapore,Sea,22000,310000,2026-11-05,2026-11-19
S-1005,C4,Delhi,Bengaluru,Air,180,46000,2026-11-06,2026-11-06
S-1006,C2,Mumbai,Kolkata,Rail,6100,39000,2026-11-07,2026-11-12
S-1007,C1,Hyderabad,Bengaluru,Road,700,9800,2026-11-08,2026-11-09
S-1008,C4,Bengaluru,Dubai,Air,240,88000,2026-11-09,2026-11-10`;

const SAMPLE_CARRIERS = `carrier_id,carrier_name,on_time_target
C1,Deccan Roadways,0.95
C2,Konkan Rail Freight,0.9
C3,Bay Ocean Lines,0.85
C4,Skyhop Air Cargo,0.98`;

const STARTER_SQL = `-- Cost per kg by mode, with each carrier's name
SELECT s.mode,
       c.carrier_name,
       count(*)                               AS shipments,
       round(sum(s.cost_inr) / sum(s.weight_kg), 2) AS inr_per_kg,
       avg(s.delivered_on - s.shipped_on)     AS avg_days
FROM sample_shipments s
JOIN sample_carriers c USING (carrier_id)
GROUP BY ALL
ORDER BY inr_per_kg DESC;`;

export default function SqlOnFiles({ initialFile, onClearInitialFile }: ToolComponentProps) {
  const [tables, setTables] = useState<LoadedTable[]>([]);
  const [sql, setSql] = useState('');
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [exportFormat, setExportFormat] = useState<TableFormat>('csv');
  const editor = useRef<HTMLTextAreaElement>(null);
  const tablesRef = useRef(tables);
  tablesRef.current = tables;

  const addFiles = useCallback(async (files: File[]) => {
    setError('');
    for (const f of files) {
      setBusy(`Loading ${f.name}`);
      try {
        const taken = new Set(tablesRef.current.map((t) => t.name));
        const t = await loadFileAsTable(f, taken);
        setTables((prev) => [...prev.filter((p) => p.name !== t.name), t]);
        setSql((cur) => cur || `SELECT *\nFROM ${quoteIdent(t.name)}\nLIMIT 100;`);
      } catch (err) {
        setError(`${f.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    setBusy('');
  }, []);
  useInitialFile(initialFile, onClearInitialFile, (f) => void addFiles([f]));

  useEffect(() => {
    // Start the engine early so the first query feels quick.
    void getDuckDb().catch((err: unknown) => setError(`The SQL engine couldn't start: ${err instanceof Error ? err.message : String(err)}`));
  }, []);

  const loadSample = async () => {
    await addFiles([
      new File([SAMPLE_SHIPMENTS], 'sample_shipments.csv', { type: 'text/csv' }),
      new File([SAMPLE_CARRIERS], 'sample_carriers.csv', { type: 'text/csv' })
    ]);
    setSql(STARTER_SQL);
  };

  const run = async () => {
    if (!sql.trim()) return;
    setBusy('Running your query');
    setError('');
    try {
      const r = await runSql(sql);
      setResult(r);
      // CREATE TABLE / INSERT statements can change the tables; refresh their row counts.
      if (/\b(create|insert|delete|update|drop|alter)\b/i.test(sql)) {
        const { conn } = await getDuckDb();
        const names = (await conn.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'main' ORDER BY table_name")).toArray().map((r) => String((r as { table_name: string }).table_name));
        const known = new Map(tablesRef.current.map((t) => [t.name, t.file]));
        setTables(await Promise.all(names.map((n) => describeTable(n, known.get(n) ?? 'made with SQL'))));
      }
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy('');
    }
  };

  const insert = (text: string) => {
    const el = editor.current;
    if (!el) return setSql((s) => s + text);
    const start = el.selectionStart;
    const next = sql.slice(0, start) + text + sql.slice(el.selectionEnd);
    setSql(next);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + text.length;
    });
  };

  const exportResult = async () => {
    if (!result) return;
    const res = await writeTable({ columns: result.columns, rows: result.rows }, exportFormat);
    saveData(res.data, `query-result.${res.ext}`, res.mime);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-4" data-testid="sql-on-files">
      <div className="space-y-4">
        <Panel title="Your tables" actions={<Btn small onClick={() => void loadSample()} testId="sql-sample">Sample data</Btn>}>
          <FileDrop accept=".csv,.tsv,.json,.jsonl,.ndjson,.xlsx,.parquet" multiple onFiles={(f) => void addFiles(f)} label="Add files" hint="CSV, TSV, JSON, Excel, Parquet. Each file becomes a table." testId="sql-pick" />
          {tables.length === 0 && <p className="text-xs text-[var(--ink-muted)]">No tables yet. Add files or try the sample data.</p>}
          <ul className="space-y-2" data-testid="sql-tables">
            {tables.map((t) => (
              <li key={t.name} className="p-2.5 bg-[var(--bg-subtle)] space-y-1" style={{ borderRadius: 'var(--radius-sm)' }}>
                <div className="flex items-center justify-between gap-2">
                  <button type="button" className="flex items-center gap-1.5 font-mono-fz text-xs font-extrabold cursor-pointer truncate" title="Insert the table name" onClick={() => insert(quoteIdent(t.name))}>
                    <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> {t.name}
                  </button>
                  <button type="button" aria-label={`Remove ${t.name}`} className="cursor-pointer text-[var(--ink-muted)] hover:text-[var(--ink)]" onClick={() => void dropTable(t.name).then(() => setTables((p) => p.filter((x) => x.name !== t.name)))}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-[var(--ink-muted)] truncate">{t.file} · {t.rows.toLocaleString()} rows</p>
                <details className="text-[11px]">
                  <summary className="cursor-pointer">{t.columns.length} columns</summary>
                  <ul className="mt-1 space-y-0.5 font-mono-fz">
                    {t.columns.map((c) => (
                      <li key={c.name}>
                        <button type="button" className="cursor-pointer hover:underline" onClick={() => insert(quoteIdent(c.name))}>{c.name}</button>{' '}
                        <span className="text-[var(--ink-muted)]">{c.type.toLowerCase()}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </Panel>
        <Notice>Runs DuckDB right in your browser, even offline. Your files stay on this device. Tables are kept until you leave the page.</Notice>
      </div>
      <div className="space-y-4 min-w-0">
        <Panel
          title="SQL"
          actions={
            <Btn primary onClick={() => void run()} disabled={!!busy || !sql.trim()} testId="sql-run">
              <Play className="w-4 h-4" aria-hidden="true" /> Run
            </Btn>
          }
        >
          <textarea
            ref={editor}
            aria-label="SQL query"
            data-testid="sql-editor"
            spellCheck={false}
            className="fz-input font-mono-fz text-xs h-48 leading-relaxed"
            placeholder="SELECT * FROM your_table LIMIT 100;"
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void run();
              }
            }}
          />
          <p className="text-[11px] text-[var(--ink-muted)]">Ctrl or Cmd + Enter runs the query. DuckDB SQL: joins, GROUP BY ALL, window functions, PIVOT, regexp and date functions all work.</p>
          {busy && <Progress value={null} label={busy} />}
          {error && <Notice tone="error"><span className="font-mono-fz whitespace-pre-wrap">{error}</span></Notice>}
        </Panel>
        {result && (
          <Panel
            title={`${result.rows.length.toLocaleString()} rows in ${result.ms < 1000 ? `${Math.round(result.ms)} ms` : `${(result.ms / 1000).toFixed(1)} s`}`}
            actions={
              result.columns.length > 0 ? (
                <>
                  <select aria-label="Export format" className="fz-select" value={exportFormat} onChange={(e) => setExportFormat(e.target.value as TableFormat)}>
                    {TABLE_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                  </select>
                  <DownloadBtn testId="sql-export" onClick={() => void exportResult()}>Export</DownloadBtn>
                </>
              ) : undefined
            }
          >
            <TablePreview columns={result.columns} rows={result.rows} max={500} testId="sql-result" />
          </Panel>
        )}
      </div>
    </div>
  );
}
