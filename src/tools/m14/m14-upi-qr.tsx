import { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { ToolComponentProps } from '../../types/tool';
import { buildUpiLink, validateUpi } from '../../engines/upi';
import { formatInr } from '../../engines/india-tax';
import { CopyBtn, DownloadBtn, Field, Notice, Panel, saveBlob, saveData } from './m14-kit';

export default function UpiQrGenerator(_props: ToolComponentProps) {
  const [vpa, setVpa] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [svg, setSvg] = useState('');

  const amt = amount.trim() ? parseFloat(amount) : undefined;
  const input = { vpa, name, amount: amt, note, reference };
  const errors = useMemo(() => (vpa || name ? validateUpi(input) : []), [vpa, name, amount, note]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = Boolean(vpa && name) && errors.length === 0;
  const link = ready ? buildUpiLink(input) : '';

  useEffect(() => {
    if (!link) {
      setSvg('');
      return;
    }
    void QRCode.toString(link, { type: 'svg', errorCorrectionLevel: 'M', margin: 2 }).then(setSvg);
    if (canvasRef.current) void drawCard(canvasRef.current, link, name, amt, vpa);
  }, [link, name, amt, vpa]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" data-testid="upi-qr">
      <Panel title="Payment details">
        <div className="space-y-3">
          <Field label="Your UPI ID" htmlFor="upi-vpa" hint="Shown in your UPI app, for example shopname@okaxis.">
            <input id="upi-vpa" className="fz-input font-mono-fz" autoComplete="off" value={vpa} onChange={(e) => setVpa(e.target.value.trim())} placeholder="name@bank" />
          </Field>
          <Field label="Name the payer sees" htmlFor="upi-name">
            <input id="upi-name" className="fz-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name or shop" />
          </Field>
          <Field label="Amount in ₹ (leave empty to let the payer type it)" htmlFor="upi-amount">
            <input id="upi-amount" inputMode="decimal" className="fz-input font-mono-fz" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Optional" />
          </Field>
          <Field label="Note (optional)" htmlFor="upi-note">
            <input id="upi-note" className="fz-input" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Invoice 42, Sunday class fee" />
          </Field>
          <Field label="Your reference number (optional)" htmlFor="upi-ref">
            <input id="upi-ref" className="fz-input font-mono-fz" maxLength={35} value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          {errors.length > 0 && <Notice tone="warn">{errors.join(' ')}</Notice>}
          <Notice>Making this code doesn't move any money. The payer scans it, checks your name and the amount in their UPI app, and approves the payment there. Double-check your UPI ID before you share the code.</Notice>
        </div>
      </Panel>
      <Panel
        title="Scan to pay"
        actions={
          ready ? (
            <>
              <DownloadBtn testId="upi-download-png" onClick={() => canvasRef.current?.toBlob((b) => b && saveBlob(b, 'upi-payment-qr.png'), 'image/png')}>PNG</DownloadBtn>
              <DownloadBtn primary={false} onClick={() => saveData(svg, 'upi-payment-qr.svg', 'image/svg+xml')}>SVG</DownloadBtn>
              <CopyBtn text={link} label="Copy UPI link" />
            </>
          ) : undefined
        }
      >
        <div className="flex justify-center">
          <canvas
            ref={canvasRef}
            width={600}
            height={760}
            className={`max-w-full h-auto ${ready ? '' : 'hidden'}`}
            style={{ width: 300, border: 'var(--border)', borderRadius: 'var(--radius-md)' }}
            aria-label="UPI payment QR code"
          />
          {!ready && <p className="text-sm text-[var(--ink-muted)] py-16 text-center">Enter your UPI ID and name to make the code.</p>}
        </div>
        {ready && <p className="text-xs font-mono-fz break-all text-[var(--ink-muted)]">{link}</p>}
      </Panel>
    </div>
  );
}

async function drawCard(canvas: HTMLCanvasElement, link: string, name: string, amount: number | undefined, vpa: string) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, link, { width: 500, margin: 1, errorCorrectionLevel: 'M' });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#1a1a1f';
  ctx.textAlign = 'center';
  ctx.font = '700 34px Inter, system-ui, sans-serif';
  ctx.fillText(truncate(name, 26), 300, 62);
  ctx.drawImage(qr, 50, 90, 500, 500);
  ctx.font = '800 40px Inter, system-ui, sans-serif';
  ctx.fillText(amount ? formatInr(amount, amount % 1 ? 2 : 0) : 'Scan to pay with any UPI app', 300, 650, 540);
  ctx.font = '500 24px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#5b5852';
  ctx.fillText(truncate(vpa, 40), 300, 700);
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  ctx.fillText(amount ? 'Scan with any UPI app' : 'Made with fizzbox.', 300, 735);
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
