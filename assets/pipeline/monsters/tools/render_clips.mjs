import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const [out, ...models] = process.argv.slice(2); // model[:own][:h]
const server = spawn('npx', ['vite', '--port', '5199', '--strictPort'], { env: { ...process.env, DEMO_ASSETS: process.env.DEMO_ASSETS ?? 'assets/output-game' }, detached: true, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 360, height: 420 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const rows = [];
const KAY0 = [['Idle_A', 0.3], ['Walking_A', 0.25], ['Melee_1H_Attack_Slice_Horizontal', 0.45], ['Melee_2H_Attack_Chop', 0.5], ['Ranged_Magic_Shoot', 0.5], ['Hit_A', 0.4], ['Death_A', 0.95]];
const OWN = ['idle', 'walk', 'chase', 'swing', 'slam', 'bolt', 'volley', 'summon', 'charge', 'pounce', 'stagger', 'dead'];
const FR = { idle: 0.3, walk: 0.25, chase: 0.25, dead: 0.97, stagger: 0.3 };
fs.mkdirSync(out, { recursive: true });
for (const spec of models) {
  const [m, mode, h] = spec.split(':');
  const own = mode === 'own';
  await page.goto(`http://localhost:5199/kay.html?model=${m}.glb${own ? '&own=1' : ''}&h=${h ?? 2.3}`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 60000 }).catch(() => {});
  const avail = await page.evaluate(() => window.__kay?.clips ?? []);
  const only = process.env.CLIPS?.split(',');
  const list = own ? OWN.filter((c) => !only || only.includes(c)).filter((c) => avail.includes(c)).map((c) => [c, FR[c] ?? 0.45]) : KAY;
  const imgs = [];
  for (const [c, f] of list) {
    await page.evaluate(([c, f]) => window.__kay.show(c, f), [c, f]);
    await page.waitForTimeout(250);
    const file = `${out}/${m}-${c}.png`;
    await page.screenshot({ path: file });
    imgs.push([c, file]);
  }
  rows.push([m, imgs]);
}
const html = `<style>body{margin:0;background:#111;color:#ddd;font:12px sans-serif}.r{display:flex;flex-wrap:wrap}figure{margin:2px}img{width:180px}</style>` + rows.map(([m, imgs]) => `<div class="r"><b style="width:90px">${m}</b>${imgs.map(([c, f]) => `<figure><img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"><figcaption>${c}</figcaption></figure>`).join('')}</div>`).join('');
await page.setViewportSize({ width: 1300, height: 400 });
await page.setContent(html);
await page.screenshot({ path: `${out}/sheet.png`, fullPage: true });
console.log('errors:', errs.slice(0, 5));
await browser.close();
process.kill(-server.pid);
