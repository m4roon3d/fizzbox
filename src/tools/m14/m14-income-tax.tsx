import { useMemo, useState } from 'react';
import type { ToolComponentProps } from '../../types/tool';
import { computeIncomeTax, formatInr, TAX_YEARS, type AgeGroup, type IncomeInput, type TaxBreakdown } from '../../engines/india-tax';
import { CopyBtn, Field, Notice, Panel, Segmented } from './m14-kit';

const num = (s: string) => Math.max(0, parseFloat(s.replace(/,/g, '')) || 0);

export default function IncomeTaxCalculator(_props: ToolComponentProps) {
  const [yearId, setYearId] = useState(TAX_YEARS[0].id);
  const [salary, setSalary] = useState('1500000');
  const [other, setOther] = useState('0');
  const [salaried, setSalaried] = useState<'yes' | 'no'>('yes');
  const [age, setAge] = useState<AgeGroup>('below60');
  const [nps, setNps] = useState('0');
  const [hra, setHra] = useState('0');
  const [c80, setC80] = useState('150000');
  const [d80, setD80] = useState('25000');
  const [ccd1b, setCcd1b] = useState('0');
  const [homeLoan, setHomeLoan] = useState('0');
  const [otherDed, setOtherDed] = useState('0');

  const rules = TAX_YEARS.find((y) => y.id === yearId) ?? TAX_YEARS[0];
  const input: IncomeInput = {
    salary: num(salary),
    otherIncome: num(other),
    ageGroup: age,
    isSalaried: salaried === 'yes',
    employerNps: num(nps),
    hraExempt: num(hra),
    sec80C: num(c80),
    sec80D: num(d80),
    sec80CCD1B: num(ccd1b),
    homeLoanInterest: num(homeLoan),
    otherDeductions: num(otherDed)
  };
  const newR = useMemo(() => computeIncomeTax(input, 'new', rules), [JSON.stringify(input), rules]); // eslint-disable-line react-hooks/exhaustive-deps
  const oldR = useMemo(() => computeIncomeTax(input, 'old', rules), [JSON.stringify(input), rules]); // eslint-disable-line react-hooks/exhaustive-deps
  const better = newR.totalTax <= oldR.totalTax ? 'new' : 'old';
  const saving = Math.abs(newR.totalTax - oldR.totalTax);

  const summary = `${rules.label}\nNew regime: ${formatInr(newR.totalTax)}\nOld regime: ${formatInr(oldR.totalTax)}\n${
    saving === 0 ? 'Both regimes cost the same.' : `The ${better} regime saves ${formatInr(saving)}.`
  }`;

  return (
    <div className="space-y-4" data-testid="income-tax-calculator">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="Your income">
          <div className="space-y-3">
            <Field label="Tax year" htmlFor="it-year" hint={rules.note}>
              <select id="it-year" className="fz-select w-full" value={yearId} onChange={(e) => setYearId(e.target.value)}>
                {TAX_YEARS.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Money id="it-salary" label="Salary or pension, per year" value={salary} onChange={setSalary} />
              <Money id="it-other" label="Other income (interest, rent, business)" value={other} onChange={setOther} />
            </div>
            <div className="flex flex-wrap gap-3">
              <Segmented label="Salaried or pensioner?" value={salaried} onChange={setSalaried} options={[{ id: 'yes', label: 'Salaried or pensioner' }, { id: 'no', label: 'Not salaried' }]} />
              <Segmented label="Age" value={age} onChange={setAge} options={[{ id: 'below60', label: 'Under 60' }, { id: '60to79', label: '60 to 79' }, { id: '80plus', label: '80 and over' }]} />
            </div>
            <Money id="it-nps" label="Employer's NPS contribution (both regimes)" value={nps} onChange={setNps} />
          </div>
        </Panel>
        <Panel title="Old regime deductions">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Money id="it-hra" label="HRA exemption" value={hra} onChange={setHra} />
            <Money id="it-80c" label="80C (PF, PPF, ELSS, LIC), up to ₹1.5 lakh" value={c80} onChange={setC80} />
            <Money id="it-80d" label="80D health insurance" value={d80} onChange={setD80} />
            <Money id="it-ccd" label="80CCD(1B) own NPS, up to ₹50,000" value={ccd1b} onChange={setCcd1b} />
            <Money id="it-home" label="Home loan interest, up to ₹2 lakh" value={homeLoan} onChange={setHomeLoan} />
            <Money id="it-otherded" label="Other deductions (80E, 80G, 80TTA)" value={otherDed} onChange={setOtherDed} />
          </div>
        </Panel>
      </div>
      <Panel title="Which regime costs less" actions={<CopyBtn text={summary} label="Copy summary" />}>
        <div className="p-4 bg-[var(--accent-yellow)] text-[#111111] font-extrabold text-base" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }} data-testid="it-verdict">
          {saving === 0 ? 'Both regimes cost the same.' : `The ${better} regime saves you ${formatInr(saving)} a year.`}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <RegimeCard title="New regime" r={newR} best={better === 'new'} />
          <RegimeCard title="Old regime" r={oldR} best={better === 'old'} />
        </div>
        <Notice>
          An estimate for normal-rate income in {rules.label}. Capital gains taxed at special rates, agricultural income and arrears are not included. Rules change with each Budget, so check with a tax professional before filing.
        </Notice>
      </Panel>
    </div>
  );
}

function Money({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label} htmlFor={id}>
      <input id={id} inputMode="numeric" className="fz-input font-mono-fz" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

function RegimeCard({ title, r, best }: { title: string; r: TaxBreakdown; best: boolean }) {
  return (
    <div className="p-3 space-y-2 bg-[var(--surface)]" style={{ border: best ? '2px solid var(--ink)' : 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold">{title}</h3>
        {best && <span className="fz-pill fz-pill-mint text-[11px] font-bold px-2 py-0.5">Lower tax</span>}
      </div>
      <div className="text-2xl font-extrabold font-mono-fz">{formatInr(r.totalTax)}</div>
      <dl className="text-xs font-mono-fz space-y-1">
        <Line k="Gross income" v={formatInr(r.grossIncome)} />
        <Line k="Deductions" v={`− ${formatInr(r.deductions)}`} />
        <Line k="Taxable income" v={formatInr(r.taxableIncome)} />
        <Line k="Tax on slabs" v={formatInr(r.slabTax)} />
        {r.rebate > 0 && <Line k="Rebate (87A)" v={`− ${formatInr(r.rebate)}`} />}
        {r.surcharge > 0 && <Line k="Surcharge" v={formatInr(r.surcharge)} />}
        <Line k="Health and education cess (4%)" v={formatInr(r.cess)} />
        <Line k="Effective rate" v={`${(r.effectiveRate * 100).toFixed(2)}%`} />
      </dl>
      <details className="text-xs">
        <summary className="cursor-pointer font-bold">Slab by slab</summary>
        <table className="w-full mt-2 font-mono-fz">
          <tbody>
            {r.slabRows.map((s) => (
              <tr key={s.from}>
                <td className="py-0.5">{formatInr(s.from)} to {formatInr(s.to)}</td>
                <td className="py-0.5 text-center">{Math.round(s.rate * 100)}%</td>
                <td className="py-0.5 text-end">{formatInr(s.tax)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-[var(--ink-muted)]">{k}</dt>
      <dd className="font-bold">{v}</dd>
    </div>
  );
}
