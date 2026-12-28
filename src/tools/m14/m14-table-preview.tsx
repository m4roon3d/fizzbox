import type { Cell } from '../../engines/tabular-io';

export function cellText(v: Cell): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString().replace('T00:00:00.000Z', '').replace('.000Z', 'Z');
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  return String(v);
}

export function TablePreview({ columns, rows, max = 200, testId }: { columns: string[]; rows: Cell[][]; max?: number; testId?: string }) {
  const shown = rows.slice(0, max);
  return (
    <div className="overflow-auto max-h-[460px] fz-scroll-area" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }} data-testid={testId}>
      <table className="text-xs font-mono-fz border-collapse min-w-full">
        <thead className="sticky top-0 bg-[var(--surface-raised,var(--surface))]">
          <tr>
            <th className="px-2 py-1.5 text-end text-[var(--ink-muted)] font-semibold" style={{ borderBlockEnd: 'var(--border)' }}>#</th>
            {columns.map((c) => (
              <th key={c} className="px-2 py-1.5 text-start font-extrabold whitespace-nowrap" style={{ borderBlockEnd: 'var(--border)' }}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((r, i) => (
            <tr key={i} className={i % 2 ? 'bg-[var(--bg-subtle)]' : ''}>
              <td className="px-2 py-1 text-end text-[var(--ink-muted)]">{i + 1}</td>
              {columns.map((_, j) => {
                const v = r[j] ?? null;
                return (
                  <td key={j} className={`px-2 py-1 whitespace-nowrap max-w-[320px] truncate ${typeof v === 'number' || typeof v === 'bigint' ? 'text-end' : ''} ${v === null ? 'text-[var(--ink-muted)] italic' : ''}`}>
                    {v === null ? 'null' : cellText(v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > max && <p className="p-2 text-xs text-[var(--ink-muted)]">Showing {max.toLocaleString()} of {rows.length.toLocaleString()} rows. Downloads include every row.</p>}
    </div>
  );
}
