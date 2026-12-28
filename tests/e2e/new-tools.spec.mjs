// Opens each new tool at phone and desktop sizes, uses it for real, and checks it works offline.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.resolve(here, '../../e2e-fixtures');
const shots = path.resolve(here, '../../test-results/screens');
fs.mkdirSync(shots, { recursive: true });

const TOOLS = [
  'sql-on-files', 'parquet-converter', 'diagram-maker', 'text-from-scans', 'heic-to-jpg', 'ai-background-remover',
  'pdf-to-word', 'subtitle-tools', 'speech-to-text', 'upi-qr-generator', 'gst-calculator', 'income-tax-calculator'
];

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|Failed to load resource: net::ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(m.text());
  });
  return errors;
}

async function open(page, slug) {
  await page.goto(`./#/tools/${slug}/`);
  await expect(page.getByText('Local execution error')).toHaveCount(0);
  await expect(page.locator(`[data-testid="${slug === 'upi-qr-generator' ? 'upi-qr' : slug}"]`)).toBeVisible({ timeout: 30_000 });
}

const fileInput = (page, slug) => page.locator(`[data-testid="${slug}"] input[type=file]`);

const shot = (page, testInfo, name) => page.screenshot({ path: path.join(shots, `${testInfo.project.name}-${name}.png`), fullPage: false });

async function pngFromCanvas(page, draw) {
  const b64 = await page.evaluate(draw);
  return Buffer.from(b64, 'base64');
}

const DOT = () => {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 240;
  const x = c.getContext('2d');
  x.fillStyle = '#f2f2f2';
  x.fillRect(0, 0, 320, 240);
  x.fillStyle = '#2a6';
  x.beginPath();
  x.arc(160, 120, 70, 0, Math.PI * 2);
  x.fill();
  return c.toDataURL('image/png').split(',')[1];
};

async function textPdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const p = doc.addPage([595, 842]);
  p.drawText('Quarterly freight report', { x: 60, y: 760, size: 24, font: bold });
  p.drawText('Road costs fell by eight percent as more loads moved by rail.', { x: 60, y: 710, size: 11, font });
  p.drawText('Rail volumes grew in every region this quarter.', { x: 60, y: 696, size: 11, font });
  p.drawText('Next steps', { x: 60, y: 650, size: 15, font: bold });
  p.drawText('- Renew the carrier contracts', { x: 60, y: 625, size: 11, font });
  return Buffer.from(await doc.save());
}

test.describe('every new tool opens cleanly', () => {
  for (const slug of TOOLS) {
    test(`opens ${slug}`, async ({ page }, testInfo) => {
      const errors = watchErrors(page);
      await open(page, slug);
      await page.waitForTimeout(800);
      await shot(page, testInfo, `open-${slug}`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, 'page should not scroll sideways').toBeLessThanOrEqual(2);
      expect(errors).toEqual([]);
    });
  }
});

test('SQL on files runs a join on sample data and exports', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await open(page, 'sql-on-files');
  await page.getByTestId('sql-sample').click();
  await expect(page.getByTestId('sql-tables')).toContainText('sample_carriers');
  await page.getByTestId('sql-run').click();
  await expect(page.getByTestId('sql-result')).toContainText('Skyhop Air Cargo');
  await shot(page, testInfo, 'sql-result');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('sql-export').click()]);
  expect(download.suggestedFilename()).toBe('query-result.csv');
  // Excel and Parquet files become tables too
  await page.getByTestId('sql-editor').fill("SELECT 42 AS answer, 'ok' AS status;");
  await page.getByTestId('sql-run').click();
  await expect(page.getByTestId('sql-result')).toContainText('42');
  expect(errors).toEqual([]);
});

test('Parquet converter turns CSV into Parquet and back', async ({ page }, testInfo) => {
  await open(page, 'parquet-converter');
  await page.getByRole('button', { name: 'Try a sample' }).click();
  await expect(page.getByTestId('pq-preview')).toContainText('Bengaluru');
  await page.locator('#pq-out').selectOption('parquet');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('pq-download').click()]);
  const file = path.join(testInfo.outputDir, dl.suggestedFilename());
  await dl.saveAs(file);
  expect(fs.readFileSync(file).subarray(0, 4).toString()).toBe('PAR1');
  await fileInput(page, 'parquet-converter').setInputFiles(file);
  await expect(page.getByTestId('pq-preview')).toContainText('Chennai');
  await shot(page, testInfo, 'parquet');
});

test('Diagram maker draws a diagram and exports PNG', async ({ page }, testInfo) => {
  await open(page, 'diagram-maker');
  await expect(page.locator('[data-testid="diagram-preview"] svg')).toBeVisible();
  await page.getByRole('button', { name: 'Sequence' }).click();
  await expect(page.getByTestId('diagram-preview')).toContainText('POST /orders');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('diagram-png').click()]);
  expect(dl.suggestedFilename()).toBe('diagram.png');
  await shot(page, testInfo, 'diagram');
});

test('Subtitle tools shift and convert', async ({ page }) => {
  await open(page, 'subtitle-tools');
  await page.locator('#sub-offset').fill('2');
  await expect(page.getByTestId('subtitle-tools')).toContainText('00:00:03,000');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('subtitle-download').click()]);
  expect(dl.suggestedFilename()).toBe('sample.vtt');
});

test('UPI QR, GST and income tax calculators', async ({ page }, testInfo) => {
  await open(page, 'upi-qr-generator');
  await page.locator('#upi-vpa').fill('fizzbox.test@oksbi');
  await page.locator('#upi-name').fill('Test Stores');
  await page.locator('#upi-amount').fill('250');
  await expect(page.getByText('upi://pay?pa=fizzbox.test%40oksbi&pn=Test%20Stores&am=250.00&cu=INR')).toBeVisible();
  await shot(page, testInfo, 'upi');
  await open(page, 'gst-calculator');
  await expect(page.getByTestId('gst-result')).toContainText('₹1,180.00');
  await open(page, 'income-tax-calculator');
  await expect(page.getByTestId('it-verdict')).toContainText('regime');
  await shot(page, testInfo, 'income-tax');
});

test('PDF to Word converts a text PDF', async ({ page }, testInfo) => {
  await open(page, 'pdf-to-word');
  await fileInput(page, 'pdf-to-word').setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: await textPdf() });
  await page.getByTestId('p2w-run').click();
  await expect(page.getByTestId('p2w-preview')).toContainText('Quarterly freight report');
  await expect(page.getByTestId('p2w-preview')).toContainText('more loads moved by rail. Rail volumes');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('p2w-download').click()]);
  expect(dl.suggestedFilename()).toBe('report.docx');
  await shot(page, testInfo, 'pdf-to-word');
});

test('Text from scans reads a photo of text', async ({ page }, testInfo) => {
  await open(page, 'text-from-scans');
  const png = await pngFromCanvas(page, () => {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 360;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#111';
    x.font = '56px Arial, sans-serif';
    x.fillText('Invoice number 4821', 60, 140);
    x.fillText('Total due: 1,250 rupees', 60, 240);
    return c.toDataURL('image/png').split(',')[1];
  });
  await fileInput(page, 'text-from-scans').setInputFiles({ name: 'scan.png', mimeType: 'image/png', buffer: png });
  await page.getByTestId('ocr-run').click();
  await expect(page.getByTestId('ocr-text')).toHaveValue(/Invoice number 4821/, { timeout: 120_000 });
  await expect(page.getByTestId('ocr-pdf')).toBeVisible();
  await shot(page, testInfo, 'ocr');
});

test('HEIC to JPG converts an iPhone photo', async ({ page }, testInfo) => {
  const heic = path.join(fixtures, 'sample.heic');
  test.skip(!fs.existsSync(heic), 'No HEIC sample was downloaded');
  await open(page, 'heic-to-jpg');
  await fileInput(page, 'heic-to-jpg').setInputFiles(heic);
  await page.getByTestId('heic-convert').click();
  await expect(page.locator('[data-testid="heic-to-jpg"] img')).toBeVisible({ timeout: 60_000 });
  await shot(page, testInfo, 'heic');
});

test('Smart background remover cuts out the subject', async ({ page }, testInfo) => {
  await open(page, 'ai-background-remover');
  const png = await pngFromCanvas(page, () => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 480;
    const x = c.getContext('2d');
    x.fillStyle = '#eef3f7';
    x.fillRect(0, 0, 640, 480);
    x.fillStyle = '#d33';
    x.beginPath();
    x.arc(320, 250, 150, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#222';
    x.fillRect(250, 60, 140, 60);
    return c.toDataURL('image/png').split(',')[1];
  });
  await fileInput(page, 'ai-background-remover').setInputFiles({ name: 'object.png', mimeType: 'image/png', buffer: png });
  await page.getByTestId('bg-run').click();
  await expect(page.getByTestId('bg-download')).toBeVisible({ timeout: 240_000 });
  const alpha = await page.evaluate(() => {
    const c = document.querySelector('[data-testid="ai-background-remover"] canvas');
    const x = c.getContext('2d');
    return { corner: x.getImageData(5, 5, 1, 1).data[3], centre: x.getImageData(320, 260, 1, 1).data[3] };
  });
  expect(alpha.corner).toBeLessThan(60);
  expect(alpha.centre).toBeGreaterThan(200);
  await shot(page, testInfo, 'background-removed');
});

test('Speech to text transcribes a recording', async ({ page }, testInfo) => {
  const wav = path.join(fixtures, 'hello.wav');
  test.skip(!fs.existsSync(wav), 'No speech sample was made');
  await open(page, 'speech-to-text');
  await fileInput(page, 'speech-to-text').setInputFiles(wav);
  await page.locator('#stt-lang').selectOption('english');
  await page.getByTestId('stt-run').click();
  await expect(page.getByTestId('stt-text')).toHaveValue(/weather|today|sunny/i, { timeout: 280_000 });
  await shot(page, testInfo, 'speech');
});

test('works offline after the first visit', async ({ browser, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Run once');
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  const explain = async (label) => {
    const alerts = await page.locator('[role=alert]').allInnerTexts().catch(() => []);
    console.log(`[offline] ${label}: alerts=${JSON.stringify(alerts)}\n${logs.slice(-25).join('\n')}`);
    await page.screenshot({ path: path.join(shots, `offline-failed-${label}.png`) }).catch(() => undefined);
  };
  await page.goto('./#/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Warm the engines and a model while online, like a first visit
  await page.reload();
  await page.goto('./#/tools/sql-on-files/');
  await page.getByTestId('sql-sample').click();
  await expect(page.getByTestId('sql-tables')).toContainText('sample_carriers');
  const words = await pngFromCanvas(page, () => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 200;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 900, 200);
    x.fillStyle = '#111';
    x.font = '60px Arial, sans-serif';
    x.fillText('Offline reading works', 40, 120);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.goto('./#/tools/text-from-scans/');
  await fileInput(page, 'text-from-scans').setInputFiles({ name: 'words.png', mimeType: 'image/png', buffer: words });
  await page.getByTestId('ocr-run').click();
  await expect(page.getByTestId('ocr-text')).toHaveValue(/Offline reading/, { timeout: 120_000 });
  await page.goto('./#/tools/ai-background-remover/');
  await fileInput(page, 'ai-background-remover').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: await pngFromCanvas(page, DOT) });
  await page.getByTestId('bg-run').click();
  await expect(page.getByTestId('bg-download')).toBeVisible({ timeout: 240_000 });

  const engineCache = await page.evaluate(async () => {
    const names = await caches.keys();
    const out = {};
    for (const n of names) out[n] = (await (await caches.open(n)).keys()).filter((r) => /engines|models|onnx/.test(r.url)).map((r) => r.url.split('/').slice(-2).join('/'));
    return { controlled: Boolean(navigator.serviceWorker.controller), out };
  });
  console.log('[offline] caches before going offline:', JSON.stringify(engineCache));

  await context.setOffline(true);
  await page.goto('./#/tools/sql-on-files/');
  await page.reload();
  await page.getByTestId('sql-sample').click();
  await expect(page.getByTestId('sql-tables')).toContainText('sample_carriers', { timeout: 60_000 }).catch(async (e) => {
    await explain('sql-sample');
    throw e;
  });
  await expect(page.getByTestId('sql-editor')).toHaveValue(/sample_carriers c USING/);
  await page.getByTestId('sql-run').click();
  await expect(page.getByTestId('sql-result')).toContainText('Deccan Roadways', { timeout: 60_000 }).catch(async (e) => {
    await explain('sql-run');
    throw e;
  });
  await page.screenshot({ path: path.join(shots, 'offline-sql.png') });

  await page.goto('./#/tools/diagram-maker/');
  await expect(page.locator('[data-testid="diagram-preview"] svg')).toBeVisible();

  await page.goto('./#/tools/ai-background-remover/');
  await expect(page.getByText('works offline')).toBeVisible();
  await fileInput(page, 'ai-background-remover').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: await pngFromCanvas(page, DOT) });
  await page.getByTestId('bg-run').click();
  await expect(page.getByTestId('bg-download')).toBeVisible({ timeout: 240_000 });
  await page.screenshot({ path: path.join(shots, 'offline-background.png') });

  await page.goto('./#/tools/text-from-scans/');
  await fileInput(page, 'text-from-scans').setInputFiles({ name: 'words.png', mimeType: 'image/png', buffer: words });
  await page.getByTestId('ocr-run').click();
  await expect(page.getByTestId('ocr-text')).toHaveValue(/Offline reading/, { timeout: 120_000 });
  await page.screenshot({ path: path.join(shots, 'offline-ocr.png') });
  await context.close();
  void browserName;
});
