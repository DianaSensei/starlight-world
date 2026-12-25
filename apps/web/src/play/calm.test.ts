import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import type { Mirror } from '@starlight/net';
import { Terrain, v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import { Eye } from './camera';
import { Height, Spring, Swing } from './calm';

const terrain = new Terrain();
const STEP = 1 / 60;
const HOME = v3(-72, terrain.ground(-72, 6, 47) + 0.55, 47);
const me = { grounded: true };
const clock = { time: 0, shown: 0 };
const alone = Object.assign(clock, { cons: new Map(), items: new Map(), players: new Map([[1, me]]), you: 1, taken: () => false }) as unknown as Mirror;

/** Hops on the spot; how far the lens goes up and down, and whether the bean leaves the picture. News of the feet is `early` pictures ahead. */
function hop(zoom: number, stir: number, early = 0): { lens: number; wide: number; out: number } {
  const cam = { position: { set: () => {} }, setTarget: () => {}, fov: 1 };
  const e = new Eye(cam as unknown as FreeCamera);
  Object.assign(e, { zoom, stir });
  const ys: number[] = [];
  const fovs: number[] = [];
  let out = 0;
  for (let i = 0; i < 400; i++) {
    const high = (k: number): number => {
      const u = (Math.max(0, k - 200) * STEP) % 0.9;
      return Math.max(0, 7.4 * u - 0.5 * 24 * u * u);
    };
    const u = (Math.max(0, i - 200) * STEP) % 0.9;
    // Twenty times a second there is news, and between two pieces of it the picture goes in a straight line.
    const from = Math.floor(i / 3) * 3;
    const y = early ? high(from) + ((high(from + 3) - high(from)) * (i - from)) / 3 : high(i);
    const news = early ? Math.floor((i + early) / 3) * 3 : i;
    me.grounded = high(news) === 0;
    Object.assign(clock, { time: news * STEP, shown: i * STEP });
    if (y === 0 && u > 0 && u < 0.7) e.land(8);
    e.update(alone, terrain, [], v3(HOME.x, HOME.y + y, HOME.z), STEP, 0, 0, 9, false);
    if (i < 200) continue;
    ys.push(e.pos.y);
    fovs.push(cam.fov);
    const top = HOME.y + y + 0.75 - e.pos.y;
    out = Math.max(out, Math.abs(Math.atan2(top, Math.hypot(HOME.x - e.pos.x, HOME.z - e.pos.z)) - e.pitch) / (cam.fov / 2));
  }
  me.grounded = true;
  Object.assign(clock, { time: 0, shown: 0 });
  return { lens: Math.max(...ys) - Math.min(...ys), wide: Math.max(...fovs) - Math.min(...fovs), out };
}

test('a hop is the business of the bean, not of the lens', () => {
  expect(hop(4.6, 0).lens).toBeLessThan(0.05);
  expect(hop(8, 0).lens).toBeLessThan(0.05);
  // Together with others the feet are on the ground in the news while the picture still shows them in the air.
  expect(hop(4.6, 0, 8).lens).toBeLessThan(0.05);
  expect(hop(8, 0, 8).lens).toBeLessThan(0.05);
  // From close behind the lens has to go along a little, or the bean would leave the picture.
  for (const zoom of [1.8, 2.6, 4.6, 8]) expect(hop(zoom, 0).out, `${zoom}`).toBeLessThan(1);
  // Through the eyes one wants to see over the wall.
  expect(hop(0, 0).lens).toBeGreaterThan(0.8);
});

test('nothing shakes or stretches the view unless it is asked for', () => {
  const run = (stir: number): { fov: number; off: number } => {
    const cam = { position: { set: () => {} }, setTarget: () => {}, fov: 1 };
    const e = new Eye(cam as unknown as FreeCamera);
    e.stir = stir;
    let off = 0;
    for (let i = 0; i < 200; i++) e.update(alone, terrain, [], HOME, STEP, 0, 0, 0, false);
    const { fov } = cam;
    const { y } = e.pos;
    e.shake = e.nod = 1;
    e.land(12);
    let wide = 0;
    for (let i = 0; i < 90; i++) {
      e.update(alone, terrain, [], HOME, STEP, 0, 0, 14, false);
      off = Math.max(off, Math.abs(e.pos.y - y));
      wide = Math.max(wide, Math.abs(cam.fov - fov));
    }
    return { fov: wide, off };
  };
  expect(run(0).off).toBeLessThan(1e-6);
  expect(run(0).fov).toBeLessThan(1e-6);
  expect(run(1).off).toBeGreaterThan(0.05);
  expect(run(1).fov).toBeGreaterThan(0.05);
});

test('stairs, kerbs and drops reach the lens without a jerk', () => {
  for (const rise of [0.25, 0.5, -0.5]) {
    const e = new Eye({ position: { set: () => {} }, setTarget: () => {}, fov: 1 } as unknown as FreeCamera);
    let [y, v, push] = [0, 0, 0];
    for (let i = 0; i < 240; i++) {
      e.update(alone, terrain, [], v3(HOME.x, HOME.y + (i > 120 ? rise : 0), HOME.z), STEP, 0, 0, 0, false);
      const w = (e.pos.y - y) / STEP;
      if (i > 100) push = Math.max(push, Math.abs(w - v) / STEP);
      [y, v] = [e.pos.y, w];
    }
    expect(push / Math.abs(rise), `${rise}`).toBeLessThan(150);
    expect(e.pos.y).toBeCloseTo(y, 3);
  }
});

test('up on a block and down again the lens does not shoot after the bean, but stays with one that falls', () => {
  for (const rise of [1, -1]) {
    const h = new Height();
    h.step(0, 4.6, null, false, STEP);
    let [at, fast] = [0, 0];
    for (let i = 0; i < 90; i++) {
      const y = h.step(rise, 4.6, null, false, STEP);
      fast = Math.max(fast, Math.abs(y - at) / STEP);
      at = y;
    }
    expect(fast, `${rise}`).toBeLessThan(6);
    expect(at).toBeCloseTo(rise, 2);
  }
  const h = new Height();
  h.step(0, 4.6, null, false, STEP);
  let off = 0;
  for (let i = 0, y = 0, v = 0; i < 90; i++) {
    v -= 20 * STEP;
    y += v * STEP;
    off = Math.max(off, Math.abs(h.step(y, 4.6, 'hop', false, STEP) - y));
  }
  expect(off).toBeLessThan(3);
});

test('the view turns by itself softly and never fast', () => {
  for (const far of [0.3, 1.2, 3.1]) {
    const s = new Swing();
    let [at, v] = [0, 0];
    for (let i = 0; i < 420; i++) {
      const by = s.step(far - at, STEP, 1.1, 1.7);
      expect(Math.abs(by / STEP)).toBeLessThan(1.1 + 1e-9);
      expect(Math.abs(by / STEP - v) / STEP).toBeLessThan(4.1);
      v = by / STEP;
      at += by;
      expect(at).toBeLessThan(far + 0.01);
    }
    expect(at).toBeCloseTo(far, 1);
  }
});

test('a spring comes to rest where it is sent, at any rate of pictures', () => {
  for (const hz of [20, 60, 120]) {
    const s = new Spring(0);
    for (let i = 0; i < hz; i++) expect(s.to(1, 0.2, 1 / hz)).toBeLessThan(1 + 1e-9);
    expect(s.at).toBeCloseTo(1, 2);
  }
});
