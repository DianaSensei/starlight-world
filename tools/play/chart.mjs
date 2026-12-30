/**
 * Photographs the archipelago from straight above for the map players open with M, and writes
 * `apps/web/public/chart-day.webp` and `chart-night.webp`. Run it again after the land or the houses change.
 *
 *   node tools/play/chart.mjs [day|night] [out folder]      URL=http://localhost:5208/
 */
import { statSync, writeFileSync } from 'node:fs';
import { open } from './drive.mjs';

/** The part of the sea that the map shows, m, as in `apps/web/src/ui/marks.ts`. */
const [X0, X1, Z0, Z1] = [-170, 190, -180, 130];
/** Pixels to a metre: of the photographs, and of the picture made of them. */
const [FINE, SOLD] = [10, 8];
const [COLS, ROWS] = [8, 8];
const [tw, th] = [(X1 - X0) / COLS, (Z1 - Z0) / ROWS];
/** Every photograph reaches this far over its neighbours and fades into them, m: smoke and waves never stand still. */
const LAP = 4;
const which = process.argv[2] ? [process.argv[2]] : ['day', 'night'];
const out = process.argv[3] ?? new URL('../../apps/web/public', import.meta.url).pathname;
process.env.LIMIT ??= '200';
const ALL = ['first', 'bridge', 'cart', 'pho', 'bell', 'lamps', 'boat', 'heavy', 'cream', 'wind', 'eggs', 'ghost', 'great'];

for (const name of which) {
  const hour = name === 'day' ? 8.3 : 21;
  const g = await open({ url: process.env.URL ?? 'http://localhost:5208/', width: Math.round((tw + LAP * 2) * FINE), height: Math.round((th + LAP * 2) * FINE), settings: { name: 'Mai', color: 2, tier: 'high', mouse: 1, music: 0, sound: 0 } });
  await g.page.click('text=Vào phố');
  await g.wait(500);
  await g.ev(([hour, wide, high, ALL]) => {
    const { app, stage } = window.pd;
    const G = app.link.host.game;
    const w = G.world;
    G.sandbox = true;
    // Lost flames are for finding: they are not on the map.
    for (let i = 0; i < 300; i++) G.flames.add(i);
    if (hour > 18) {
      // The great lantern has been burning for long: no fireworks over the photographs.
      app.wasDone = ALL.length;
      G.done.splice(0, 99, ...ALL);
    }
    const p = w.players.values().next().value;
    const hide = document.createElement('style');
    hide.textContent = '#ui > * { visibility: hidden !important; }';
    document.head.append(hide);
    window.over = null;
    setInterval(() => {
      if (!window.over) return;
      w.wish = { season: 1, kind: 'clear' };
      w.time = 1440 * 5 + ((hour - 17.2 + 24) % 24) * 60;
      p.body.setTranslation({ x: window.over[0], y: 120, z: window.over[1] }, true);
      p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      G.changed = true;
    }, 30);
    const cam = stage.camera;
    const look = stage.look.bind(stage);
    stage.look = () => {
      if (window.over) {
        const [x, z] = window.over;
        // Clouds and waves stand still, or the photographs would not fit together.
        app.time = 300;
        cam.mode = 1;
        [cam.orthoLeft, cam.orthoRight, cam.orthoTop, cam.orthoBottom] = [-wide / 2, wide / 2, high / 2, -high / 2];
        cam.position.set(x, 85, z);
        const to = cam.position.clone();
        to.set(x, 0, z - 0.02);
        cam.setTarget(to);
      }
      look();
    };
  }, [hour, tw + LAP * 2, th + LAP * 2, ALL]);
  const shots = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      await g.ev((v) => (window.over = v), [X0 + (c + 0.5) * tw, Z0 + (r + 0.5) * th]);
      await g.wait(shots.length ? 500 : 5000);
      shots.push([c, r, `data:image/png;base64,${(await g.page.screenshot()).toString('base64')}`]);
    }
  }
  const sheet = await g.browser.newPage();
  const url = await sheet.evaluate(async ([shots, W, H, COLS, ROWS, lap]) => {
    const canvas = (w, h) => {
      const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      return [cv, ctx];
    };
    const [cv, ctx] = canvas(W, H);
    for (const [c, r, src] of shots) {
      const i = new Image();
      i.src = src;
      await i.decode();
      const [l, t] = [Math.round((c * W) / COLS) - lap, Math.round((r * H) / ROWS) - lap];
      const [w, h] = [Math.round(((c + 1) * W) / COLS) + lap - l, Math.round(((r + 1) * H) / ROWS) + lap - t];
      const [one, o] = canvas(w, h);
      o.drawImage(i, 0, 0, w, h);
      // What lies under its left and upper edge shows through there.
      o.globalCompositeOperation = 'destination-in';
      for (const [first, x, y] of [[!c, lap * 2, 0], [!r, 0, lap * 2]]) {
        if (first) continue;
        const fade = o.createLinearGradient(0, 0, x, y);
        fade.addColorStop(0, '#0000');
        fade.addColorStop(1, '#000');
        o.fillStyle = fade;
        o.fillRect(0, 0, w, h);
      }
      ctx.drawImage(one, l, t);
    }
    return cv.toDataURL('image/webp', 0.82);
  }, [shots, (X1 - X0) * SOLD, (Z1 - Z0) * SOLD, COLS, ROWS, LAP * SOLD]);
  if (g.errors.length) {
    console.log(name, 'not written:', g.errors.length, 'errors', g.errors.slice(0, 2));
    process.exit(1);
  }
  const file = `${out}/chart-${name}.webp`;
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log(name, shots.length, 'photographs', Math.round(statSync(file).size / 1024), 'KB');
  await g.browser.close();
}
process.exit(0);
