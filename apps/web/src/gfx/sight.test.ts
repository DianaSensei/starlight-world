import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { expect, test } from 'vitest';
import { Sight } from './sight';

const FOV = 0.95;
const ASPECT = 1.76;
/** Where one shadow map ends and the next begins, m, and how far they run into each other. */
const SPLIT = [7.6, 21.9, 110];
const BLEND = 0.08;

/** An eye at `at` that looks along `yaw` and `pitch`, with the sun `low` over the horizon. */
function look(at: Vector3, yaw: number, pitch: number, sun: Vector3): { s: Sight; f: Vector3; r: Vector3; u: Vector3 } {
  const f = new Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const r = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const u = Vector3.Cross(r, f);
  const s = new Sight();
  s.bands = SPLIT.map((x) => x * (1 + BLEND));
  const c = { position: at, fov: FOV, getDirectionToRef: (l: Vector3, out: Vector3) => out.copyFrom(l.x ? r : l.y ? u : f) };
  s.update(c as unknown as FreeCamera, ASPECT, sun);
  return { s, f, r, u };
}

test('whatever lies in the shadow of something finds it in the shadow map it looks into', () => {
  let seed = 7;
  const rnd = (a: number, b: number): number => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let seen = 0;
  let spared = 0;
  for (let i = 0; i < 6000; i++) {
    const at = new Vector3(0, rnd(1, 14), 0);
    const h = rnd(0.35, 1.4);
    const a = rnd(0, 7);
    const sun = new Vector3(Math.cos(a) * Math.cos(h), -Math.sin(h), Math.sin(a) * Math.cos(h));
    const { s, f, r, u } = look(at, rnd(0, 7), rnd(-1, 0.3), sun);
    const far = rnd(2, 90);
    const b = rnd(0, 7);
    const size = rnd(0.2, 3);
    const p = { x: Math.cos(b) * far, y: rnd(0, 18), z: Math.sin(b) * far };
    const first = s.band(p, size, Math.max(3, p.y));
    if (first > 0) spared++;
    // Its middle and its rim, down along the light to the ground.
    for (const [x, y, z] of [[0, 0, 0], [size, 0, 0], [0, 0, size], [0, -size, 0]]) {
      const t = (p.y + y) / -sun.y;
      if (t < 0) continue;
      const g = new Vector3(p.x + x + sun.x * t, 0, p.z + z + sun.z * t).subtractInPlace(at);
      const deep = Vector3.Dot(g, f);
      if (deep < 0.1 || deep > SPLIT[2] || Math.abs(Vector3.Dot(g, r)) > deep * Math.tan(FOV / 2) * ASPECT || Math.abs(Vector3.Dot(g, u)) > deep * Math.tan(FOV / 2)) continue;
      seen++;
      expect(s.sees(p, size, true, Math.max(3, p.y))).toBe(true);
      if (size < Math.hypot(p.x, p.y - at.y, p.z) * 0.004) continue;
      expect(first).toBeLessThanOrEqual(SPLIT.findIndex((x) => deep <= x));
    }
  }
  expect(seen).toBeGreaterThan(1500);
  expect(spared).toBeGreaterThan(1500);
});

test('what flies high over the street has a shadow there, for somebody who looks at the ground', () => {
  const { s } = look(new Vector3(0, 2, 0), 0, -0.6, new Vector3(0.5, -0.8, 0).normalize());
  // Its shadow falls three metres in front of the eye.
  const p = { x: -12.5, y: 20, z: -3 };
  expect(s.sees(p, 1.5, true)).toBe(false);
  expect(s.sees(p, 1.5, true, p.y)).toBe(true);
  expect(s.band(p, 1.5, p.y)).toBe(0);
});

test('a thing is shown by one of its models at a time, never by two and never by none, however the eye goes', () => {
  const sun = new Vector3(0.5, -0.8, 0).normalize();
  const { s } = look(new Vector3(0, 6, 0), 0, 0, sun);
  const c = { position: new Vector3(0, 6, 0), fov: FOV, getDirectionToRef: (l: Vector3, out: Vector3) => out.copyFrom(l.x ? new Vector3(1, 0, 0) : l.y ? new Vector3(0, 1, 0) : new Vector3(0, 0, -1)) };
  const steps = [[0, 24], [24, 62], [62, 1e9]] as const;
  for (let i = 0; i < 400; i++) {
    // It walks backwards, and one of the models is sorted again in the middle of a step.
    c.position.z += 0.31;
    s.update(c as unknown as FreeCamera, ASPECT, sun);
    for (const still of [true, false]) expect(steps.filter(([from, far]) => s.level({ x: 3, y: 1, z: -2 }, 3.3, from, far, still))).toHaveLength(1);
  }
});

test('no lantern is left out that wet stone in the picture shines back to the eye', () => {
  let seed = 11;
  const rnd = (a: number, b: number): number => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let bright = 0;
  let spared = 0;
  for (let i = 0; i < 60000; i++) {
    const high = rnd(0.5, 14);
    const { s, f, r, u } = look(new Vector3(0, high, 0), rnd(0, 7), rnd(-1.4, 0.4), new Vector3(0.5, -0.8, 0).normalize());
    // A spot on the ground somewhere in the picture, a little uneven, and a lantern around it.
    const t = Math.tan(FOV / 2);
    const way = f.add(r.scale(rnd(-t, t) * ASPECT)).add(u.scale(rnd(-t, t))).normalize();
    const a = rnd(0, 7);
    const far = rnd(1, 48);
    const l = { x: Math.cos(a) * far, y: rnd(1, 9), z: Math.sin(a) * far };
    if (!s.shines(l)) spared++;
    if (way.y > -0.02) continue;
    const spot = way.scale(-high / way.y);
    const n = new Vector3(rnd(-0.06, 0.06), 1, rnd(-0.06, 0.06)).normalize();
    const back = way.subtract(n.scale(2 * Vector3.Dot(way, n)));
    const [bl, dx, dz] = [Math.hypot(back.x, back.z) || 1, l.x - spot.x, l.z - spot.z];
    const d = Math.hypot(dx, dz);
    const [along, side] = [(back.x * dx + back.z * dz) / bl / d, (back.x * dz - back.z * dx) / bl / d];
    if (along < 0) continue;
    const up = (l.y / d - back.y / bl) / (0.35 + back.y / bl);
    // As `ground.ts` has it: how much of the lantern the spot shines back.
    const gleam = Math.exp(-side * side * 34 - up * up * 1.3) / (1 + d * d * 0.006);
    if (gleam < 0.02) continue;
    bright++;
    expect(s.shines(l)).toBe(true);
  }
  expect(bright).toBeGreaterThan(300);
  expect(spared).toBeGreaterThan(20000);
});
