// India GST and personal income tax calculators. Pure functions, amounts in rupees.
//
// RULES CHANGE EVERY BUDGET. Each rule set says the year it applies to; update or add one each year.
// - Income tax: tax year 2026-27 (1 Apr 2026 - 31 Mar 2027, the first year under the Income-tax Act 2025).
//   Budget 2026 kept the slabs, rebate and standard deduction of FY 2025-26, so both years share one table.
// - GST: the GST 2.0 rates in force from 22 Sep 2025 (main slabs 5% and 18%, 40% for luxury and sin goods).

export interface Slab {
  upTo: number; // upper bound of the slab (Infinity for the last)
  rate: number; // 0.05 = 5%
}

export interface RegimeRules {
  slabs: Slab[];
  standardDeduction: number;
  rebateIncomeLimit: number;
  rebateMax: number;
  rebateMarginalRelief: boolean;
  surcharge: Array<{ above: number; rate: number }>;
}

export interface TaxYearRules {
  id: string;
  label: string;
  note: string;
  cess: number;
  newRegime: RegimeRules;
  oldRegime: {
    below60: Slab[];
    senior60to79: Slab[];
    superSenior80: Slab[];
    standardDeduction: number;
    rebateIncomeLimit: number;
    rebateMax: number;
    surcharge: Array<{ above: number; rate: number }>;
    caps: { sec80C: number; sec80CCD1B: number; homeLoanInterest: number };
  };
}

const L = 100_000;
const CR = 10_000_000;

const NEW_REGIME_2025: RegimeRules = {
  slabs: [
    { upTo: 4 * L, rate: 0 },
    { upTo: 8 * L, rate: 0.05 },
    { upTo: 12 * L, rate: 0.1 },
    { upTo: 16 * L, rate: 0.15 },
    { upTo: 20 * L, rate: 0.2 },
    { upTo: 24 * L, rate: 0.25 },
    { upTo: Infinity, rate: 0.3 }
  ],
  standardDeduction: 75_000,
  rebateIncomeLimit: 12 * L,
  rebateMax: 60_000,
  rebateMarginalRelief: true,
  surcharge: [
    { above: 50 * L, rate: 0.1 },
    { above: 1 * CR, rate: 0.15 },
    { above: 2 * CR, rate: 0.25 }
  ]
};

const OLD_REGIME_2025: TaxYearRules['oldRegime'] = {
  below60: [
    { upTo: 2.5 * L, rate: 0 },
    { upTo: 5 * L, rate: 0.05 },
    { upTo: 10 * L, rate: 0.2 },
    { upTo: Infinity, rate: 0.3 }
  ],
  senior60to79: [
    { upTo: 3 * L, rate: 0 },
    { upTo: 5 * L, rate: 0.05 },
    { upTo: 10 * L, rate: 0.2 },
    { upTo: Infinity, rate: 0.3 }
  ],
  superSenior80: [
    { upTo: 5 * L, rate: 0 },
    { upTo: 10 * L, rate: 0.2 },
    { upTo: Infinity, rate: 0.3 }
  ],
  standardDeduction: 50_000,
  rebateIncomeLimit: 5 * L,
  rebateMax: 12_500,
  surcharge: [
    { above: 50 * L, rate: 0.1 },
    { above: 1 * CR, rate: 0.15 },
    { above: 2 * CR, rate: 0.25 },
    { above: 5 * CR, rate: 0.37 }
  ],
  caps: { sec80C: 1.5 * L, sec80CCD1B: 50_000, homeLoanInterest: 2 * L }
};

export const TAX_YEARS: readonly TaxYearRules[] = [
  {
    id: '2026-27',
    label: 'Tax year 2026-27 (1 Apr 2026 to 31 Mar 2027)',
    note: 'First year under the Income-tax Act 2025. Budget 2026 kept the 2025-26 slabs, rebate and standard deduction.',
    cess: 0.04,
    newRegime: NEW_REGIME_2025,
    oldRegime: OLD_REGIME_2025
  },
  {
    id: '2025-26',
    label: 'FY 2025-26 (AY 2026-27)',
    note: 'Rules from Budget 2025, used for returns filed in 2026.',
    cess: 0.04,
    newRegime: NEW_REGIME_2025,
    oldRegime: OLD_REGIME_2025
  }
];

export type AgeGroup = 'below60' | '60to79' | '80plus';

export interface IncomeInput {
  salary: number; // gross salary or pension (after exempt allowances you enter as hraExempt)
  otherIncome: number; // interest, rent after 30% deduction, business, etc. (normal-rate income)
  ageGroup: AgeGroup;
  isSalaried: boolean;
  employerNps: number; // 80CCD(2), allowed in both regimes
  // Old regime only
  hraExempt: number;
  sec80C: number;
  sec80D: number;
  sec80CCD1B: number;
  homeLoanInterest: number;
  otherDeductions: number;
}

export interface TaxBreakdown {
  regime: 'new' | 'old';
  grossIncome: number;
  deductions: number;
  taxableIncome: number;
  slabTax: number;
  rebate: number;
  surcharge: number;
  cess: number;
  totalTax: number;
  effectiveRate: number; // of gross income
  slabRows: Array<{ from: number; to: number; rate: number; tax: number }>;
}

export function slabTax(income: number, slabs: Slab[]): { tax: number; rows: TaxBreakdown['slabRows'] } {
  let prev = 0;
  let tax = 0;
  const rows: TaxBreakdown['slabRows'] = [];
  for (const s of slabs) {
    if (income <= prev) break;
    const portion = Math.min(income, s.upTo) - prev;
    const t = portion * s.rate;
    rows.push({ from: prev, to: Math.min(income, s.upTo), rate: s.rate, tax: t });
    tax += t;
    prev = s.upTo;
  }
  return { tax, rows };
}

function surchargeWithRelief(
  income: number,
  taxAfterRebate: number,
  table: Array<{ above: number; rate: number }>,
  slabs: Slab[]
): number {
  let applicable: { above: number; rate: number } | undefined;
  for (const row of table) if (income > row.above) applicable = row;
  if (!applicable) return 0;
  const raw = taxAfterRebate * applicable.rate;
  // Marginal relief: tax + surcharge may not exceed the tax at the threshold plus the income above it.
  const idx = table.indexOf(applicable);
  const prevRate = idx > 0 ? table[idx - 1].rate : 0;
  const atThreshold = slabTax(applicable.above, slabs).tax;
  const capTotal = atThreshold * (1 + prevRate) + (income - applicable.above);
  return Math.max(0, Math.min(raw, capTotal - taxAfterRebate));
}

const roundTo10 = (n: number) => Math.round(n / 10) * 10; // tax is rounded to the nearest 10 rupees

export function computeIncomeTax(input: IncomeInput, regime: 'new' | 'old', rules: TaxYearRules): TaxBreakdown {
  const gross = Math.max(0, input.salary) + Math.max(0, input.otherIncome);
  let deductions = 0;
  let slabs: Slab[];
  let rebateLimit: number;
  let rebateMax: number;
  let marginal = false;
  let surchargeTable: Array<{ above: number; rate: number }>;
  if (regime === 'new') {
    const r = rules.newRegime;
    if (input.isSalaried) deductions += Math.min(r.standardDeduction, Math.max(0, input.salary));
    deductions += Math.max(0, input.employerNps);
    slabs = r.slabs;
    rebateLimit = r.rebateIncomeLimit;
    rebateMax = r.rebateMax;
    marginal = r.rebateMarginalRelief;
    surchargeTable = r.surcharge;
  } else {
    const r = rules.oldRegime;
    if (input.isSalaried) deductions += Math.min(r.standardDeduction, Math.max(0, input.salary));
    deductions += Math.max(0, input.hraExempt);
    deductions += Math.min(r.caps.sec80C, Math.max(0, input.sec80C));
    deductions += Math.max(0, input.sec80D);
    deductions += Math.min(r.caps.sec80CCD1B, Math.max(0, input.sec80CCD1B));
    deductions += Math.min(r.caps.homeLoanInterest, Math.max(0, input.homeLoanInterest));
    deductions += Math.max(0, input.otherDeductions);
    deductions += Math.max(0, input.employerNps);
    slabs = input.ageGroup === '80plus' ? r.superSenior80 : input.ageGroup === '60to79' ? r.senior60to79 : r.below60;
    rebateLimit = r.rebateIncomeLimit;
    rebateMax = r.rebateMax;
    surchargeTable = r.surcharge;
  }
  deductions = Math.min(deductions, gross);
  const taxable = Math.max(0, Math.round((gross - deductions) / 10) * 10);
  const { tax, rows } = slabTax(taxable, slabs);
  let rebate = 0;
  if (taxable <= rebateLimit) {
    rebate = Math.min(tax, rebateMax);
  } else if (marginal) {
    const excess = taxable - rebateLimit;
    if (tax > excess) rebate = tax - excess;
  }
  const afterRebate = tax - rebate;
  const surcharge = surchargeWithRelief(taxable, afterRebate, surchargeTable, slabs);
  const cess = (afterRebate + surcharge) * rules.cess;
  const totalTax = roundTo10(afterRebate + surcharge + cess);
  return {
    regime,
    grossIncome: gross,
    deductions,
    taxableIncome: taxable,
    slabTax: tax,
    rebate,
    surcharge,
    cess,
    totalTax,
    effectiveRate: gross > 0 ? totalTax / gross : 0,
    slabRows: rows
  };
}

// ---------------- GST ----------------

export interface GstRate {
  rate: number;
  label: string;
}

export const GST_RULES_LABEL = 'GST 2.0 rates in force from 22 Sep 2025';

export const GST_RATES: readonly GstRate[] = [
  { rate: 0, label: '0% (nil-rated and exempt)' },
  { rate: 0.25, label: '0.25% (rough diamonds and stones)' },
  { rate: 3, label: '3% (gold, silver, jewellery)' },
  { rate: 5, label: '5% (essentials, merit rate)' },
  { rate: 18, label: '18% (standard rate)' },
  { rate: 40, label: '40% (luxury and sin goods)' }
];

export interface GstResult {
  base: number;
  gst: number;
  total: number;
  cgst: number;
  sgst: number;
  igst: number;
}

/**
 * mode 'add': amount is before GST. mode 'remove': amount already includes GST.
 * interState: IGST in full; otherwise CGST and SGST split half and half.
 */
export function computeGst(amount: number, ratePct: number, mode: 'add' | 'remove', interState: boolean): GstResult {
  const a = Math.max(0, amount);
  const r = Math.max(0, ratePct) / 100;
  const base = mode === 'add' ? a : a / (1 + r);
  const gst = base * r;
  const total = base + gst;
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const g = round2(gst);
  const half = round2(g / 2);
  return {
    base: round2(base),
    gst: g,
    total: round2(total),
    cgst: interState ? 0 : half,
    sgst: interState ? 0 : round2(g - half),
    igst: interState ? g : 0
  };
}

export function formatInr(n: number, decimals = 0): string {
  const safe = Number.isFinite(n) ? n : 0;
  return '₹' + safe.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
