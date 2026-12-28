// UPI scan-to-pay links (NPCI "upi://pay" deep links) for QR codes. Making the code moves no money:
// the payer's UPI app shows the details and they approve the payment there.

export interface UpiInput {
  vpa: string; // payee UPI ID, e.g. shopname@okaxis
  name: string; // payee name shown in the payer's app
  amount?: number; // rupees; leave empty to let the payer type it
  note?: string; // transaction note
  reference?: string; // your own order or invoice number
}

const VPA_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,63}$/;

export function isValidVpa(vpa: string): boolean {
  return VPA_RE.test(vpa.trim());
}

export function validateUpi(input: UpiInput): string[] {
  const errors: string[] = [];
  if (!isValidVpa(input.vpa)) errors.push('Enter a UPI ID like name@bank.');
  if (!input.name.trim()) errors.push('Enter the payee name.');
  if (input.amount !== undefined) {
    if (!Number.isFinite(input.amount) || input.amount <= 0) errors.push('The amount must be more than 0.');
    else if (input.amount > 100_000_00) errors.push('That amount is above what UPI allows in one payment.');
  }
  if ((input.note ?? '').length > 80) errors.push('Keep the note under 80 characters.');
  return errors;
}

export function buildUpiLink(input: UpiInput): string {
  const params: Array<[string, string]> = [
    ['pa', input.vpa.trim()],
    ['pn', input.name.trim()]
  ];
  if (input.amount !== undefined && Number.isFinite(input.amount) && input.amount > 0) {
    params.push(['am', input.amount.toFixed(2)]);
  }
  params.push(['cu', 'INR']);
  if (input.note?.trim()) params.push(['tn', input.note.trim()]);
  if (input.reference?.trim()) params.push(['tr', input.reference.trim()]);
  const query = params.map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%20/g, '%20')}`).join('&');
  return `upi://pay?${query}`;
}

export function parseUpiLink(link: string): Partial<UpiInput> | null {
  if (!/^upi:\/\/pay\?/i.test(link.trim())) return null;
  const q = new URLSearchParams(link.trim().replace(/^upi:\/\/pay\?/i, ''));
  const am = q.get('am');
  return {
    vpa: q.get('pa') ?? '',
    name: q.get('pn') ?? '',
    amount: am ? parseFloat(am) : undefined,
    note: q.get('tn') ?? undefined,
    reference: q.get('tr') ?? undefined
  };
}
