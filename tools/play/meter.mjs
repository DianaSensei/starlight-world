// How long the graphics card needs for one picture: draws the same moment many times over and waits until the card is done.
// Several pages can be compared, such as this folder and main; they take turns. Nothing else may draw meanwhile.
//   RATIO=1.4 node tools/play/meter.mjs high market,woods new=http://localhost:5188/ main=http://localhost:5190/
import { open } from './drive.mjs';

const [tier = 'high', where = 'market', ...list] = process.argv.slice(2);
const RATIO = Number(process.env.RATIO ?? 1.4);
const PICTURES = 24;
const TURNS = 7;
/** Where the bean stands, and which way the eye looks. */
const PLACES = { market: [6, 30, 0.6, -0.12], woods: [-84, 14, -0.9, -0.12], home: [-72, 50, 2.6, -0.12], shore: [50, 46, 0.8, -0.1] };

const pages = await Promise.all((list.length ? list : [`page=${process.env.URL ?? 'http://localhost:5188/'}`]).map(async (l) => {
  const cut = l.indexOf('=');
  const g = await open({ url: l.slice(cut + 1), width: 1512, height: 860, dpr: 2, settings: { name: 'Thử', color: 3, tier, mouse: 1, music: 0, sound: 0 } });
  g.name = l.slice(0, cut);
  await g.page.click('text=Vào phố');
  await g.wait(2500);
  await g.ev((ratio) => {
    const { app, stage } = pd;
    const w = app.link.host.game.world;
    w.wish = { season: 0, kind: 'clear' };
    Object.assign(stage.pace, { wait: 1e9, ratio });
    Object.assign(window, { at: null, still: false, held: [], raf: window.requestAnimationFrame.bind(window) });
    window.requestAnimationFrame = (f) => (still ? (held.push(f), 0) : raf(f));
    setInterval(() => {
      if (!at || still) return;
      w.time = 1440 * 5 + 17 * 60;
      const { body } = w.players.values().next().value;
      body.setTranslation({ x: at[0], y: app.terrain.ground(at[0], 60, at[1]) + 0.6, z: at[1] }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      Object.assign(app.eye, { yaw: at[2], pitch: at[3], zoom: 4.6 });
    }, 16);
    window.burst = (n) => {
      const e = stage.engine;
      const gl = e._gl;
      // Asking for a pixel is what makes the page wait for the card.
      const wait = () => {
        e.restoreDefaultFramebuffer();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      };
      for (let i = 0; i < 3; i++) stage.scene.render();
      wait();
      const t = performance.now();
      for (let i = 0; i < n; i++) stage.scene.render();
      const page = performance.now() - t;
      wait();
      return [(performance.now() - t) / n, page / n];
    };
  }, RATIO);
  return g;
}));

const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
for (const place of where.split(',')) {
  await Promise.all(pages.map((g) => g.ev((a) => void (at = a), PLACES[place])));
  await pages[0].wait(3000);
  await Promise.all(pages.map((g) => g.ev(() => void (still = true))));
  await pages[0].wait(300);
  const took = pages.map(() => []);
  for (let i = 0; i < TURNS; i++) for (let k = 0; k < pages.length; k++) {
    const j = (k + i) % pages.length;
    took[j].push(await pages[j].ev((n) => burst(n), PICTURES));
  }
  const tell = (g, l) => `${g.name} ${mid(l.map((x) => x[0])).toFixed(2)} ms (${Math.min(...l.map((x) => x[0])).toFixed(1)}..${Math.max(...l.map((x) => x[0])).toFixed(1)}), of the page ${mid(l.map((x) => x[1])).toFixed(1)}`;
  console.log(tier, place.padEnd(7), pages.map((g, i) => tell(g, took[i])).join(' | '));
  await Promise.all(pages.map((g) => g.ev(() => {
    still = false;
    for (const f of held.splice(0)) raf(f);
  })));
}
console.log('errors', pages.map((g) => g.errors.length).join());
await Promise.all(pages.map((g) => g.browser.close()));
process.exit(0);
