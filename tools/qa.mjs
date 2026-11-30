#!/usr/bin/env node
/**
 * Minimal QA driver: static server + headless Chrome over the CDP pipe transport (no dependencies).
 * Usage: [EXT=1] node tools/qa.mjs <scenario.mjs> [outDir]
 *  - EXT=1 loads ../extension as an unpacked extension (Extensions.loadUnpacked) → page.extId
 * The scenario module exports `default async function (page)`.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'extension');
const PORT = 8765;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [, , scenarioPath, outArg] = process.argv;
const OUT = path.resolve(outArg || 'qa-shots');
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  let p = path.join(ROOT, decodeURIComponent(u.pathname));
  if (!p.startsWith(ROOT)) return res.writeHead(403).end();
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) {
    const alt = path.join(ROOT, '..', 'tools', path.basename(u.pathname));
    if (fs.existsSync(alt)) p = alt;
    else return res.writeHead(404).end('nf');
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const userDir = fs.mkdtempSync('/tmp/qa-chrome-');
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${userDir}`,
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--disable-gpu', '--mute-audio',
  '--window-size=1280,900', 'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toChrome = chrome.stdio[3];
const fromChrome = chrome.stdio[4];
let pendingBuf = Buffer.alloc(0);
let msgId = 0;
const pending = new Map();
const logs = [];
let pageSession = null;

fromChrome.on('data', (chunk) => {
  pendingBuf = Buffer.concat([pendingBuf, chunk]);
  let i;
  while ((i = pendingBuf.indexOf(0)) >= 0) {
    const raw = pendingBuf.subarray(0, i).toString('utf8');
    pendingBuf = pendingBuf.subarray(i + 1);
    handle(JSON.parse(raw));
  }
});

function handle(m) {
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(m.error.message)) : resolve(m.result);
    return;
  }
  if (m.sessionId !== pageSession) return;
  if (m.method === 'Runtime.consoleAPICalled') logs.push(`[console.${m.params.type}] ` + m.params.args.map((a) => a.value ?? a.description).join(' '));
  else if (m.method === 'Runtime.exceptionThrown') logs.push(`[exception] ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
  else if (m.method === 'Log.entryAdded' && !/favicon/.test(m.params.entry.url || '')) logs.push(`[log.${m.params.entry.level}] ${m.params.entry.text} ${m.params.entry.url || ''}`);
}

function rawSend(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    toChrome.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
  });
}

const page = { base: `http://127.0.0.1:${PORT}`, out: OUT, logs, sleep, extId: null };

if (process.env.EXT) {
  const r = await rawSend('Extensions.loadUnpacked', { path: ROOT });
  page.extId = r.id;
  console.log('extension id:', page.extId);
  await sleep(800);
}

const { targetId } = await rawSend('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await rawSend('Target.attachToTarget', { targetId, flatten: true });
pageSession = sessionId;
const send = (method, params = {}) => rawSend(method, params, sessionId);
page.send = send;
page.rawSend = rawSend;
await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');

Object.assign(page, {
  async viewport(width, height, scale = 1) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
  },
  async goto(url, wait = 900) {
    await send('Page.navigate', { url: /^[a-z-]+:/.test(url) ? url : page.base + url });
    await sleep(wait);
  },
  async eval(expr) {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  },
  async click(selector, wait = 400) {
    const ok = await page.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    if (!ok) throw new Error(`click: not found ${selector}`);
    await sleep(wait);
  },
  async shot(name, { fullPage = false, transparent = false, clip } = {}) {
    if (transparent) await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const params = { format: 'png', captureBeyondViewport: fullPage };
    if (clip) params.clip = { ...clip, scale: 1 };
    else if (fullPage) {
      const { cssContentSize } = await send('Page.getLayoutMetrics');
      params.clip = { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height, scale: 1 };
    }
    const r = await send('Page.captureScreenshot', params);
    const file = path.join(OUT, `${name}.png`);
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  },
});

let code = 0;
try {
  const mod = await import(pathToFileURL(path.resolve(scenarioPath)).href);
  await mod.default(page);
} catch (e) {
  console.error('SCENARIO ERROR:', e.message);
  code = 1;
} finally {
  if (logs.length) console.log('--- browser logs ---\n' + logs.join('\n'));
  try { await rawSend('Browser.close'); } catch { /* ignore */ }
  chrome.kill('SIGTERM');
  server.close();
  setTimeout(() => process.exit(code), 300);
}
