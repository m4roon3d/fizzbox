import { useMemo, useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { computeGst, formatInr, GST_RATES, GST_RULES_LABEL } from '../../engines/india-tax';
import { CopyBtn, Field, Notice, Panel, Segmented } from './m14-kit';

export default function GstCalculator(_props: ToolComponentProps) {
  const [amount, setAmount] = useState('1000');
  const [rate, setRate] = useState('18');
  const [custom, setCustom] = useState('12');
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [supply, setSupply] = useState<'intra' | 'inter'>('intra');

  const ratePct = rate === 'custom' ? parseFloat(custom) || 0 : parseFloat(rate);
  const value = parseFloat(amount.replace(/,/g, '')) || 0;
  const r = useMemo(() => computeGst(value, ratePct, mode, supply === 'inter'), [value, ratePct, mode, supply]);

  const summary = [
    `Amount before GST: ${formatInr(r.base, 2)}`,
    supply === 'inter' ? `IGST @ ${ratePct}%: ${formatInr(r.igst, 2)}` : `CGST @ ${ratePct / 2}%: ${formatInr(r.cgst, 2)}\nSGST @ ${ratePct / 2}%: ${formatInr(r.sgst, 2)}`,
    `Total GST: ${formatInr(r.gst, 2)}`,
    `Total amount: ${formatInr(r.total, 2)}`
  ].join('\n');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="gst-calculator">
      <Panel title="Amount and rate">
        <div className="space-y-3">
          <Segmented
            label="Is GST already included?"
            value={mode}
            onChange={setMode}
            options={[
              { id: 'add', label: 'Add GST to a price' },
              { id: 'remove', label: 'Price already includes GST' }
            ]}
          />
          <Field label={mode === 'add' ? 'Price before GST (₹)' : 'Price including GST (₹)'} htmlFor="gst-amount">
            <input id="gst-amount" inputMode="decimal" className="fz-input font-mono-fz" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="GST rate" htmlFor="gst-rate">
            <select id="gst-rate" className="fz-select w-full" value={rate} onChange={(e) => setRate(e.target.value)}>
              {GST_RATES.map((g) => (
                <option key={g.rate} value={String(g.rate)}>
                  {g.label}
                </option>
              ))}
              <option value="custom">Another rate (older invoices, cess)</option>
            </select>
          </Field>
          {rate === 'custom' && (
            <Field label="Rate (%)" htmlFor="gst-custom" hint="12% and 28% were the slabs before 22 Sep 2025.">
              <input id="gst-custom" inputMode="decimal" className="fz-input font-mono-fz" value={custom} onChange={(e) => setCustom(e.target.value)} />
            </Field>
          )}
          <Segmented
            label="Where is it supplied?"
            value={supply}
            onChange={setSupply}
            options={[
              { id: 'intra', label: 'Same state (CGST + SGST)' },
              { id: 'inter', label: 'Another state (IGST)' }
            ]}
          />
          <Notice>Rates: {GST_RULES_LABEL}. Check the rate for your item with your accountant or the CBIC rate list.</Notice>
        </div>
      </Panel>
      <Panel title="Result" actions={<CopyBtn text={summary} label="Copy breakdown" />}>
        <div className="space-y-2 font-mono-fz text-sm" data-testid="gst-result">
          <Row label="Amount before GST" value={formatInr(r.base, 2)} />
          {supply === 'inter' ? (
            <Row label={`IGST @ ${ratePct}%`} value={formatInr(r.igst, 2)} />
          ) : (
            <>
              <Row label={`CGST @ ${trim(ratePct / 2)}%`} value={formatInr(r.cgst, 2)} />
              <Row label={`SGST @ ${trim(ratePct / 2)}%`} value={formatInr(r.sgst, 2)} />
            </>
          )}
          <Row label="Total GST" value={formatInr(r.gst, 2)} />
          <div className="p-3 bg-[var(--accent-yellow)] text-[#111111] flex items-center justify-between font-extrabold" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
            <span>Total amount</span>
            <span className="text-lg">{formatInr(r.total, 2)}</span>
          </div>
        </div>
      </Panel>
    </div>
  );
}

const trim = (n: number) => String(Math.round(n * 1000) / 1000);

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2 bg-[var(--bg-subtle)]" style={{ borderRadius: 'var(--radius-sm)' }}>
      <span className="text-[var(--ink-muted)]">{label}</span>
      <span className="font-bold">{value}</span>
    </div>
  );
}
