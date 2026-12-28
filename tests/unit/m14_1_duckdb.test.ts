// @vitest-environment node
// Checks that DuckDB's core build (the one fizzbox. ships) handles what "SQL on files" asks of it,
// with every extension download switched off, as it runs offline in the browser.
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tableToIpc } from '../../src/engines/sql-files';
import { parseJsonTable, readParquet, writeParquet } from '../../src/engines/tabular-io';

const require = createRequire(import.meta.url);

async function openDb() {
  const duckdb = require('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs');
  const dist = path.dirname(require.resolve('@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs'));
  const bundles = {
    mvp: { mainModule: path.join(dist, 'duckdb-mvp.wasm'), mainWorker: path.join(dist, 'duckdb-node-mvp.worker.cjs') },
    eh: { mainModule: path.join(dist, 'duckdb-eh.wasm'), mainWorker: path.join(dist, 'duckdb-node-eh.worker.cjs') }
  };
  const db = await duckdb.createDuckDB(bundles, new duckdb.VoidLogger(), duckdb.NODE_RUNTIME);
  await db.instantiate();
  const conn = db.connect();
  conn.query('SET autoinstall_known_extensions = false');
  conn.query('SET autoload_known_extensions = false');
  return { db, conn };
}

describe('SQL on files with DuckDB core, offline', () => {
  it('reads CSV, joins an Arrow table made from JSON and Parquet, and aggregates', async () => {
    const { db, conn } = await openDb();
    db.registerFileText('orders.csv', 'id,customer,amount,placed\n1,A,10.5,2026-01-02\n2,B,20,2026-01-03\n3,A,5,2026-02-01\n');
    conn.query("CREATE TABLE orders AS SELECT * FROM read_csv_auto('orders.csv')");

    const customers = parseJsonTable('[{"customer":"A","city":"Bengaluru"},{"customer":"B","city":"Pune"}]');
    conn.insertArrowFromIPCStream(await tableToIpc(customers), { name: 'customers', create: true });

    const pq = await writeParquet({ columns: ['customer', 'tier', 'since'], rows: [['A', 1, new Date('2024-05-01')], ['B', 2, null]] });
    const pqTable = await readParquet(pq.buffer.slice(pq.byteOffset, pq.byteOffset + pq.byteLength) as ArrayBuffer);
    conn.insertArrowFromIPCStream(await tableToIpc(pqTable), { name: 'tiers', create: true });

    const res = conn.query(`
      SELECT c.city, t.tier, sum(o.amount) AS total, count(*) AS n, max(o.placed) AS last_order
      FROM orders o JOIN customers c USING (customer) JOIN tiers t USING (customer)
      GROUP BY ALL ORDER BY total DESC`);
    const rows = res.toArray().map((r: { toJSON(): Record<string, unknown> }) => r.toJSON());
    expect(rows).toHaveLength(2);
    expect(rows[0].city).toBe('Pune');
    expect(rows[0].total).toBe(20);
    expect(Number(rows[1].tier)).toBe(1);
    expect(Number(rows[1].n)).toBe(2);
    const types = conn.query('DESCRIBE tiers').toArray().map((r: { toJSON(): Record<string, unknown> }) => r.toJSON());
    expect(types.map((t: Record<string, unknown>) => t.column_type)).toEqual(['VARCHAR', 'BIGINT', 'TIMESTAMP_MS']);
  }, 60_000);
});
