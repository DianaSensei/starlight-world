// What is held out to be built must show its colours: gold where it fits, red where something is lacking, never a black shape. Counts black dots.
//   OUT=/tmp/ghosts TIER=high node tools/play/ghosts.mjs   ; pictures go to OUT if it is set. Exit code 1 when anything is black.
import { mkdirSync } from 'node:fs';
import { open } from './drive.mjs';

const { OUT, TIER = 'high' } = process.env;
if (OUT) mkdirSync(OUT, { recursive: true });
const g = await open({ width: 1280, height: 760, dpr: 1, settings: { name: 'Thử', color: 3, tier: TIER, mouse: 1, music: 0, sound: 0 } });
await g.page.click('text=Vào phố');
await g.wait(2000);
await g.ev(() => {
  const { app, stage } = pd;
  const s = app.link.host.game;
  const w = s.world;
  Object.assign(stage.pace, { wait: 1e9, ratio: 1 });
  w.wish = { season: 0, kind: 'clear' };
  s.level = 6;
  s.changed = true;
  globalThis.hour = 12;
  setInterval(() => {
    w.time = 1440 * 5 + ((hour - 17.2 + 24) % 24) * 60;
    const { body } = w.players.values().next().value;
    body.setTranslation({ x: -66, y: app.terrain.ground(-66, 60, 32) + 0.6, z: 32 }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    Object.assign(app.eye, { yaw: 3.1, pitch: -0.42, zoom: 4.6 });
  }, 16);
});
await g.wait(1500);
/** Everything the drawings take: so many of each. */
const bag = (n) => g.ev((n) => {
  const s = pd.app.link.host.game;
  for (const k of ['stone', 'wood', 'bamboo', 'iron', 'copper', 'chip', 'rubber', 'cloth', 'sand', 'glass', 'plastic', 'paper']) s.bag[k] = n;
  s.changed = true;
}, n);
let worst = 0;
async function look(name) {
  await g.wait(900);
  if (OUT) await g.page.screenshot({ path: `${OUT}/${name}.png` });
  const r = await g.ev(() => new Promise((done) => requestAnimationFrame(() => {
    const [W, H] = [320, 190];
    const t = document.createElement('canvas');
    Object.assign(t, { width: W, height: H });
    const q = t.getContext('2d', { willReadFrequently: true });
    q.drawImage(document.querySelector('canvas'), 0, 0, W, H);
    const d = q.getImageData(0, 0, W, H).data;
    let black = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 6) black++;
    const { ghosts, tip } = pd.app.hands;
    done({ black, ghosts: ghosts.length, fit: ghosts.filter((x) => x.ok).length, bad: tip?.bad ?? '' });
  })));
  // A picture without anything held out proves nothing.
  const fail = r.black > 3 || r.ghosts === 0;
  if (fail) worst = 1;
  console.log(`${fail ? 'WRONG' : 'ok   '} ${name.padEnd(18)} ${String(r.black).padStart(5)} black dots, ${r.fit}/${r.ghosts} fit ${r.bad}`);
}
await bag(300);
await g.key('1');
await look('part');
await bag(0);
await look('part-short');
await bag(300);
await g.key('Escape');
await g.wait(300);
if (await g.page.locator('.panel').count()) await g.key('Escape');
await g.key('b');
await g.wait(600);
const card = g.page.locator('.panel .card', { has: g.page.locator('button.go:not([disabled])') }).nth(3);
await card.scrollIntoViewIfNeeded();
await card.locator('button.go').first().click();
await look('drawing');
await bag(0);
await look('drawing-short');
await g.ev(() => void (globalThis.hour = 22));
await look('drawing-night');
console.log('errors', g.errors.length, g.errors.slice(0, 3));
await g.browser.close();
process.exit(worst || g.errors.length ? 1 : 0);
