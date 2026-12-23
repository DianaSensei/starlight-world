// A scripted player: opens the game in Chrome and offers small helpers to act and look.
import { chromium } from 'playwright-core';

export async function open({ url = process.env.URL ?? 'http://localhost:5188/', width = 1440, height = 810, settings, save, touch = false, dpr = Number(process.env.DPR ?? 1) } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...(process.env.UNCAPPED ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])] });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const errors = [];
  // A stuck run ends by itself instead of holding the terminal.
  const stop = setTimeout(() => {
    console.log('TIME IS UP');
    void browser.close().then(() => process.exit(3));
  }, Number(process.env.LIMIT ?? 60) * 1000);
  browser.on('disconnected', () => clearTimeout(stop));
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    errors.push(m.text().slice(0, 600));
    console.log(`[${m.type()}]`, m.text().slice(0, 600));
  });
  page.on('pageerror', (e) => {
    errors.push(e.message);
    if (errors.length < 4) console.log('[pageerror]', e.message, e.stack?.split('\n').slice(0, 5).join('\n'));
  });
  await page.addInitScript(([s, g]) => {
    if (s) localStorage.setItem('phodau.settings', JSON.stringify(s));
    if (g) localStorage.setItem('phodau.save', JSON.stringify(g));
  }, [settings ? { look: 2, ...settings } : { name: 'Thử', color: 3, tier: 'high', look: 2, mouse: 1, music: 0, sound: 0 }, save]);
  await page.goto(url);
  await page.waitForFunction('window.pd', null, { timeout: 12000 });
  await page.waitForTimeout(1500);
  const g = {
    browser, page, errors,
    shot: (name) => page.screenshot({ path: `${process.env.OUT ?? '/tmp/pd'}/${name}.png` }),
    ev: (f, a) => page.evaluate(f, a),
    wait: (ms) => page.waitForTimeout(ms),
    key: (k) => page.keyboard.press(k),
    down: (k) => page.keyboard.down(k),
    up: (k) => page.keyboard.up(k),
    /** Turns the camera until the reticle is on a point. */
    look: async (x, y, z) => {
      for (let i = 0; i < 9; i++) {
        await page.evaluate(([X, Y, Z]) => {
          const e = window.pd.app.eye;
          const d = [X - e.pos.x, Y - e.pos.y, Z - e.pos.z];
          e.yaw = Math.atan2(d[0], d[2]);
          e.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));
        }, [x, y, z]);
        await page.waitForTimeout(70);
      }
    },
    me: () => page.evaluate(() => ({ ...window.pd.app.mirror.players.get(window.pd.app.mirror.you).track.p })),
    /** Walks to a place by looking at it and holding W. */
    walk: async (x, z, near = 0.8, run = true, limit = 12000) => {
      const t0 = Date.now();
      if (run) await page.keyboard.down('Shift');
      await page.keyboard.down('w');
      let d = 99;
      while (Date.now() - t0 < limit) {
        d = await page.evaluate(([X, Z]) => {
          const a = window.pd.app;
          const p = a.mirror.players.get(a.mirror.you).track.p;
          a.eye.yaw = Math.atan2(X - p.x, Z - p.z);
          return Math.hypot(X - p.x, Z - p.z);
        }, [x, z]);
        if (d < near) break;
        await page.waitForTimeout(40);
      }
      await page.keyboard.up('w');
      if (run) await page.keyboard.up('Shift');
      return d;
    },
    /** Steers the machine with W A S D through points on the ground; resolves with the distance left. */
    ride: async (con, pts, { near = 2, limit = 30000, top = 7 } = {}) => {
      const held = new Set();
      const set = async (k, on) => {
        if (on === held.has(k)) return;
        if (on) held.add(k);
        else held.delete(k);
        await (on ? page.keyboard.down(k) : page.keyboard.up(k));
      };
      const t0 = Date.now();
      let i = 0;
      let l = 99;
      while (Date.now() - t0 < limit) {
        const s = await page.evaluate((id) => {
          const g = window.pd.app.link.host.game;
          const m = g.world.machines.get(id);
          const seat = m.con.parts.find((p) => p.kind === 'seat');
          const p = m.posOf(seat);
          const b = m.bodyOf(seat);
          const a = m.dirOf(seat, { x: 0, y: 0, z: 1 });
          const y = (seat.yaw * Math.PI) / 2;
          const f = m.dirOf(seat, { x: Math.sin(y), y: 0, z: Math.cos(y) });
          void a;
          const v = b.linvel();
          return { x: p.x, y: p.y, z: p.z, yaw: Math.atan2(f.x, f.z), v: Math.hypot(v.x, v.z) };
        }, con);
        const [x, z] = pts[i];
        l = Math.hypot(x - s.x, z - s.z);
        const last = i === pts.length - 1;
        if (l < (last ? near : 4)) {
          if (last) break;
          i++;
          continue;
        }
        let err = Math.atan2(x - s.x, z - s.z) - s.yaw;
        err = Math.atan2(Math.sin(err), Math.cos(err));
        const max = last && l < 10 ? Math.max(1.6, l * 0.7) : top;
        await set('w', s.v < max && Math.abs(err) < 1.2);
        await set('s', s.v > max + 1.5);
        await set('a', err > 0.12);
        await set('d', err < -0.12);
        await page.waitForTimeout(40);
      }
      for (const k of ['w', 'a', 's', 'd']) await set(k, false);
      return l;
    },
    town: () => page.evaluate(() => window.pd.app.mirror.town),
    tip: () => page.evaluate(() => window.pd.app.hands.tip),
    click: (button = 'left') => page.mouse.click(720, 405, { button }),
  };
  return g;
}
