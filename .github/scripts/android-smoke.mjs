// Drives fizzbox. on the virtual phone through Chrome DevTools (debug builds only).
// Usage: node .github/scripts/android-smoke.mjs <output folder>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'smoke';
const routes = JSON.parse(fs.readFileSync('specs/routes.json', 'utf8'));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const screenshot = (name) => fs.writeFileSync(path.join(out, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p']));
const adbShell = (...args) => execFileSync('adb', ['shell', ...args], { encoding: 'utf8' });
const summary = [];
const failures = [];
const log = (line) => {
  console.log(line);
  summary.push(line);
};

async function findPage() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const list = await (await fetch('http://127.0.0.1:9222/json/list')).json();
      const page = list.find((t) => t.type === 'page' && t.url.startsWith('https://localhost'));
      if (page) return page;
    } catch {
      // DevTools not up yet
    }
    await sleep(1000);
  }
  throw new Error('Could not reach the app page through DevTools');
}

function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) {
      for (const fn of listeners) fn(msg);
    }
  });
  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  return {
    ready,
    on: (fn) => listeners.push(fn),
    send(method, params = {}) {
      id += 1;
      ws.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    close: () => ws.close()
  };
}

const page = await findPage();
const cdp = connect(page.webSocketDebuggerUrl);
await cdp.ready;

let currentRoute = '/';
const exceptions = [];
cdp.on((msg) => {
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    exceptions.push({ route: currentRoute, text: d.exception?.description?.split('\n')[0] ?? d.text });
  }
});
await cdp.send('Runtime.enable');

const evaluate = async (expression) => {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
};

// 1. Start-up, offline
const start = await evaluate(`({
  native: document.documentElement.classList.contains('fz-native'),
  isNative: Boolean(window.Capacitor && window.Capacitor.isNativePlatform()),
  online: navigator.onLine,
  viewport: document.querySelector('meta[name=viewport]').content,
  links: document.querySelectorAll('a[href^="#/"]').length,
  title: document.title
})`);
log(`Start-up (airplane mode on, online=${start.online}): "${start.title}", ${start.links} links on the home page, native=${start.isNative}`);
if (!start.native || !start.isNative) failures.push('The app did not detect that it runs as a phone app');
if (start.links < 10) failures.push('The home page did not render');
screenshot('01-home');

// 2. Every page
const errorMarks = ['Local execution error', 'Tool module pending batch load'];
const broken = [];
let visited = 0;
for (const route of routes) {
  currentRoute = route;
  await evaluate(`location.hash = ${JSON.stringify(`#${route}`)}`);
  let text = '';
  for (let i = 0; i < 8; i += 1) {
    await sleep(250);
    text = await evaluate(`document.body.innerText.length > 40 ? document.body.innerText : ''`);
    if (text) break;
  }
  visited += 1;
  const mark = errorMarks.find((m) => text.includes(m));
  if (!text) broken.push(`${route}: blank page`);
  else if (mark) broken.push(`${route}: ${mark}`);
  if (route === '/pdf/') screenshot('02-pdf-category');
  if (route === '/settings/') screenshot('03-settings');
  if (route === '/tools/json-formatter/') screenshot('04-json-formatter');
}
log(`Opened ${visited} pages offline; ${broken.length} failed to render`);
for (const b of broken) log(`- ${b}`);
if (broken.length) failures.push(`${broken.length} pages failed to render`);

// 3. Saving a file goes to Android's "Save to" screen
await evaluate(`location.hash = '#/'`);
await sleep(1000);
await evaluate(`(() => {
  const url = URL.createObjectURL(new Blob(['fizzbox smoke test'], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'fizzbox-smoke.txt';
  a.click();
  URL.revokeObjectURL(url);
})()`);
let picker = '';
for (let i = 0; i < 20 && !/documentsui/i.test(picker); i += 1) {
  await sleep(500);
  picker = adbShell('dumpsys', 'window', 'displays').split('\n').filter((l) => /mCurrentFocus|mFocusedApp/.test(l)).join(' ');
}
screenshot('05-save-to-screen');
if (/documentsui/i.test(picker)) log('Saving a file opened Android\'s "Save to" screen');
else failures.push(`Saving a file did not open the "Save to" screen (focus: ${picker.trim()})`);
adbShell('input', 'keyevent', '4');
await sleep(1500);

// 4. Back button goes back a page instead of closing the app
await evaluate(`location.hash = '#/pdf/'`);
await sleep(800);
adbShell('input', 'keyevent', '4');
await sleep(1200);
const afterBack = adbShell('pidof', 'io.github.m4roon3d.fizzbox').trim();
const hashAfterBack = afterBack ? await evaluate('location.hash') : '';
log(`Back button: app ${afterBack ? 'still open' : 'closed'}, now at "${hashAfterBack}"`);
if (!afterBack) failures.push('The back button closed the app instead of going back');

const uniqueExceptions = [...new Map(exceptions.map((e) => [e.text, e])).values()];
log(`Uncaught script errors: ${uniqueExceptions.length}`);
for (const e of uniqueExceptions.slice(0, 20)) log(`- ${e.route}: ${e.text}`);

fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ start, visited, broken, exceptions, failures }, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Virtual phone check\n\n${summary.join('\n')}\n\n${failures.length ? `**Failed:** ${failures.join('; ')}` : '**Passed**'}\n`);
}
cdp.close();
if (failures.length) {
  for (const f of failures) console.log(`::error::${f}`);
  process.exit(1);
}
console.log('Virtual phone check passed');
