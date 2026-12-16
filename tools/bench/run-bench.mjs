#!/usr/bin/env node
/**
 * Runs the graphics benchmark page (apps/web/bench.html) in Chrome and prints a summary.
 *
 *   node tools/bench/run-bench.mjs [--tiers=standard,high] [--scenes=day,night,rain,snow,wide,crowd]
 *     [--secs=4] [--out=/tmp/starlight-bench.json] [--shots=/tmp/starlight-bench-shots]
 *     [--chrome=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome] [--headed]
 *
 * Starts its own Vite dev server on a free port and a headless Chrome with remote debugging;
 * each tier is a fresh page load. No dependencies beyond Node 22 (global WebSocket/fetch).
 * On a machine where headless Chrome falls back to SwiftShader the GPU numbers are only
 * relative; record real-GPU numbers (or --headed) for the baseline.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...v] = a.replace(/^--/, '').split('=');
    return [k, v.length ? v.join('=') : '1'];
  }),
);
const tiers = (args.tiers ?? 'standard,high').split(',').map((s) => s.trim()).filter(Boolean);
const scenes = args.scenes ?? 'day,night,rain,snow,wide,crowd';
const secs = args.secs ?? '4';
const outFile = args.out ?? '/tmp/starlight-bench.json';
const shotsDir = args.shots ?? '';
const camera = args.camera ?? '';
// extra page parameters for A/B runs, e.g. --extra=bump=0&wear=0
const extra = args.extra ?? '';
const chromePath = args.chrome ?? process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const headed = args.headed === '1';
const timeoutMs = Number(args.timeout ?? 240) * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
const waitHttp = async (url, ms) => {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {}
    await sleep(200);
  }
  return false;
};

const vitePort = await freePort();
const cdpPort = await freePort();
const profile = mkdtempSync(path.join(tmpdir(), 'starlight-bench-chrome-'));
const chromeArgs = [
  ...(headed ? [] : ['--headless=new']),
  `--remote-debugging-port=${cdpPort}`,
  '--remote-allow-origins=*',
  `--user-data-dir=${profile}`,
  '--no-sandbox',
  '--disable-gpu-sandbox',
  '--window-size=1440,900',
  '--hide-scrollbars',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
  // Headless has no display vsync: without these requestAnimationFrame is throttled to a few fps.
  ...(headed ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync']),
  '--mute-audio',
  ...(process.env.CHROME_FLAGS ? process.env.CHROME_FLAGS.split(/\s+/).filter(Boolean) : []),
  'about:blank',
];

let vite = null;
let chrome = null;
let viteLog = '';
const cleanup = () => {
  try {
    chrome?.kill('SIGTERM');
  } catch {}
  try {
    vite?.kill('SIGTERM');
  } catch {}
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {}
};
process.on('exit', cleanup);
process.on('SIGINT', () => process.exit(130));
process.on('SIGTERM', () => process.exit(143));

async function cdpPage(url) {
  const target = await fetch(`http://127.0.0.1:${cdpPort}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then((r) => r.json());
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const pageLog = [];
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    let m;
    try {
      m = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params?.exceptionDetails;
      pageLog.push(`page exception: ${d?.exception?.description || d?.text || 'unknown'}`);
    } else if (m.method === 'Runtime.consoleAPICalled' && (m.params?.type === 'error' || m.params?.type === 'warning')) {
      pageLog.push(`page ${m.params.type}: ${(m.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ')}`);
    }
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) reject(new Error(JSON.stringify(m.error)));
      else resolve(m.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  await send('Runtime.enable');
  return { target, ws, send, pageLog };
}

async function evalValue(send, expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'evaluation failed');
  return r.result?.value;
}

async function main() {
  // 1) Vite dev server
  vite = spawn('npx', ['vite', '--config', 'apps/web/vite.config.ts', '--port', String(vitePort), '--strictPort'], {
    cwd: repo,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  vite.stdout.on('data', (d) => (viteLog += d));
  vite.stderr.on('data', (d) => (viteLog += d));
  const base = `http://127.0.0.1:${vitePort}`;
  if (!(await waitHttp(`${base}/bench.html`, 30000))) throw new Error(`Vite did not start:\n${viteLog}`);

  // 2) Chrome
  chrome = spawn(chromePath, chromeArgs, { cwd: repo, stdio: ['ignore', 'ignore', 'pipe'] });
  let chromeLog = '';
  chrome.stderr.on('data', (d) => (chromeLog += d));
  if (!(await waitHttp(`http://127.0.0.1:${cdpPort}/json/version`, 20000))) {
    throw new Error(`Chrome remote debugging did not start (${chromePath}):\n${chromeLog}\n--- vite ---\n${viteLog}`);
  }

  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const runs = [];
  for (const tier of tiers) {
    const url = `${base}/bench.html?tier=${encodeURIComponent(tier)}&scenes=${encodeURIComponent(scenes)}&secs=${encodeURIComponent(secs)}${shotsDir ? '&shot=1' : ''}${camera ? `&camera=${encodeURIComponent(camera)}` : ''}${extra ? `&${extra}` : ''}`;
    console.log(`[bench] ${tier}: ${url}`);
    const { target, ws, send, pageLog } = await cdpPage(url);
    try {
      const until = Date.now() + timeoutMs;
      let result = null;
      let lastText = '';
      let lastReport = 0;
      while (Date.now() < until) {
        const raw = await evalValue(
          send,
          `(() => { const r = window.__benchResult; return r ? JSON.stringify(r) : (document.getElementById('out')?.textContent?.startsWith('ERROR') ? JSON.stringify({ error: document.getElementById('out').textContent }) : null); })()`,
        );
        if (raw) {
          result = JSON.parse(raw);
          break;
        }
        const text = await evalValue(send, `document.getElementById('out')?.textContent?.slice(0, 200) || ''`);
        if (text !== lastText || Date.now() - lastReport > 10000) {
          lastText = text;
          lastReport = Date.now();
          console.log(`[bench] ${tier}: ${JSON.stringify(text)}`);
        }
        await sleep(1000);
      }
      if (!result) throw new Error(`timeout after ${timeoutMs / 1000}s waiting for ${tier}\npage log:\n${pageLog.join('\n')}\nvite log:\n${viteLog.slice(-2000)}`);
      if (result.error) throw new Error(`${tier}: ${result.error}`);
      runs.push(result);
      if (shotsDir) {
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        const file = path.join(shotsDir, `${tier}-${scenes.replace(/,/g, '-')}.png`);
        writeFileSync(file, Buffer.from(shot.data, 'base64'));
        console.log(`[bench] ${tier}: screenshot ${file}`);
      }
      const sc = result.scenes.map((s) => `${s.scene} ${s.fps}fps ${s.drawCalls}dc`).join(' | ');
      console.log(`[bench] ${tier}: build ${result.buildMs}ms, gpu ${result.gpu}`);
      console.log(`         ${sc}`);
    } finally {
      try {
        ws.close();
      } catch {}
      try {
        await fetch(`http://127.0.0.1:${cdpPort}/json/close/${target.id}`);
      } catch {}
    }
  }
  const report = { machine: { platform: process.platform, arch: process.arch, node: process.version }, runs };
  writeFileSync(outFile, JSON.stringify(report, null, 2));
  console.log(`[bench] wrote ${outFile}`);
}

main()
  .catch((e) => {
    console.error('[bench] FAILED:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => {
    cleanup();
    process.exit(process.exitCode ?? 0);
  });
