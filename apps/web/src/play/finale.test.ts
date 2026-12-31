import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { SKY, v3, type Vec } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { Fx } from '../view/fx';
import { Finale } from './finale';
import type { Sound } from './sound';

const DT = 1 / 60;
const EYES = SKY.h + 1.6;
/** A lens that only remembers where it is put and what it looks at. */
class Lens {
  p = v3();
  to = v3();
  fov = 1;
  position = { set: (x: number, y: number, z: number): void => void (this.p = v3(x, y, z)), clone: () => ({ set: v3 }) };
  setTarget = (l: Vec): void => void (this.to = v3(l.x, l.y, l.z));
}

test.each([
  ['beside it, looking at it', v3(SKY.x, EYES, SKY.z + 6), 0],
  ['beside it, looking away', v3(SKY.x, EYES, SKY.z + 6), Math.PI],
  ['at the rim in the east', v3(SKY.x + 12, EYES, SKY.z), 1],
  ['at the rim in the west', v3(SKY.x - 12, EYES, SKY.z), -1],
  ['in a machine 50 m away', v3(SKY.x, EYES, SKY.z + 50), Math.PI],
] as const)('the film never whips the view around: %s', (_, pos, yaw) => {
  const film = new Finale();
  const lens = new Lens();
  film.start(pos);
  let was: { p: Vec; f: Vec; v: number } | null = null;
  let [spin, jolt, fast] = [0, 0, 0];
  for (let t = 0; t < 13.1; t += DT) {
    film.step(DT, pos, { shell: () => {} } as unknown as Fx, {} as Sound);
    if (!film.tour(false)) continue;
    film.film(lens as unknown as FreeCamera, { pos, yaw, pitch: 0 });
    const { p, to } = lens;
    const l = Math.hypot(to.x - p.x, to.y - p.y, to.z - p.z);
    const f = v3((to.x - p.x) / l, (to.y - p.y) / l, (to.z - p.z) / l);
    // It starts from the player's own view.
    if (!was) expect(Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z) + Math.abs(f.x - Math.sin(yaw)) + Math.abs(f.z - Math.cos(yaw))).toBeLessThan(0.05);
    const v: number = was ? Math.hypot(p.x - was.p.x, p.y - was.p.y, p.z - was.p.z) / DT : 0;
    if (was) {
      spin = Math.max(spin, Math.acos(Math.min(1, f.x * was.f.x + f.y * was.f.y + f.z * was.f.z)) / DT);
      jolt = Math.max(jolt, Math.abs(v - was.v));
    }
    fast = Math.max(fast, v);
    was = { p, f, v };
  }
  expect(spin).toBeLessThan(1);
  expect(jolt).toBeLessThan(0.5);
  expect(fast).toBeLessThan(20);
  // At its end it looks down at the islands in the north, from above the lantern.
  expect(was!.p.y).toBeGreaterThan(SKY.h + 20);
  expect(was!.f.y).toBeLessThan(-0.1);
});

test('whoever was far away gets to see it afterwards, and the picture is dark while the lens jumps there and back', () => {
  const film = new Finale();
  const lens = new Lens();
  const pos = v3(-60, 4, 40);
  const step = (page = false): { films: boolean; dark: boolean; opens: boolean } => {
    const opens = film.step(DT, pos, { shell: () => {} } as unknown as Fx, {} as Sound);
    const films = film.tour(page);
    if (films) film.film(lens as unknown as FreeCamera, { pos, yaw: 2, pitch: 0 });
    return { films, dark: film.dark(films, DT), opens };
  };
  film.start(pos);
  expect(film.missed).toBe(true);
  let opened = 0;
  for (let t = 0; t < 14; t += DT) {
    const s = step(opened > 0);
    expect(s.films || s.dark).toBe(false);
    if (s.opens) opened++;
  }
  expect(opened).toBe(1);
  film.again();
  expect(film.missed).toBe(false);
  let [spin, fast] = [0, 0];
  let was: { p: Vec; yaw: number } | null = null;
  for (let t = 0; t < 14; t += DT) {
    const s = step(opened > 1);
    if (s.opens) opened++;
    if (!s.films) {
      expect(s.dark).toBe(true);
      continue;
    }
    const yaw = Math.atan2(lens.to.x - lens.p.x, lens.to.z - lens.p.z);
    if (was) {
      fast = Math.max(fast, Math.hypot(lens.p.x - was.p.x, lens.p.y - was.p.y, lens.p.z - was.p.z) / DT);
      spin = Math.max(spin, Math.abs(Math.atan2(Math.sin(yaw - was.yaw), Math.cos(yaw - was.yaw))) / DT);
    } else {
      // Its first picture is of the lantern, and nobody sees how it got there.
      expect(Math.hypot(lens.p.x - SKY.x, lens.p.z - SKY.z)).toBeLessThan(25);
      expect(s.dark).toBe(true);
    }
    was = { p: lens.p, yaw };
  }
  expect(opened).toBe(2);
  expect(fast).toBeLessThan(20);
  expect(spin).toBeLessThan(1);
  // Back again once the page is shut.
  expect(step()).toMatchObject({ films: false, dark: true });
  for (let t = 0; t < 0.4; t += DT) step();
  expect(step().dark).toBe(false);
});
