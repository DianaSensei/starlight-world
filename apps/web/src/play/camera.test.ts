import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import type { Mirror } from '@starlight/net';
import { BUILDINGS, Terrain, v3, type Building, type Vec } from '@starlight/sim';
import { expect, test } from 'vitest';
import { Eye } from './camera';
import { WALLS } from './lane';

const terrain = new Terrain();
const nobody = { cons: new Map(), items: new Map(), players: new Map(), you: 0, taken: () => false } as unknown as Mirror;
const lens = (): Eye => new Eye({ position: { set: () => {} }, setTarget: () => {}, fov: 1 } as unknown as FreeCamera);
const STEP = 1 / 60;
/** Lets the lens settle, then turns it round once in three seconds; tells every distance from the bean and how fast it changed. */
function turn(e: Eye, at: Vec, each?: (d: number) => void): { far: number[]; pace: number } {
  const go = (): number => {
    e.update(nobody, terrain, [], at, STEP, 0, 0, 0, false);
    return Math.hypot(e.pos.x - at.x, e.pos.y - at.y - 0.42, e.pos.z - at.z);
  };
  let was = 0;
  for (let i = 0; i < 120; i++) was = go();
  const far: number[] = [];
  let pace = 0;
  for (let i = 0; i < 180; i++) {
    e.yaw += (2 * Math.PI) / 180;
    const d = go();
    each?.(d);
    pace = Math.max(pace, Math.abs(d - was) / STEP);
    far.push(d);
    was = d;
  }
  return { far, pace };
}
const beside = (b: Building, x: number, z: number): Vec => {
  const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const at = v3(b.x + x * cs + z * sn, 0, b.z - x * sn + z * cs);
  return v3(at.x, terrain.ground(at.x, 6, at.z) + 0.55, at.z);
};
/** How deep a place lies inside a building, m; below zero outside. */
const inside = (b: Building, p: Vec): number => {
  const [cs, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const [dx, dz] = [p.x - b.x, p.z - b.z];
  const [hx, hy, hz] = b.half!;
  return Math.min(hx - Math.abs(dx * cs - dz * sn), hy * 2 - (p.y - b.y), hz - Math.abs(dx * sn + dz * cs));
};

const TREES = BUILDINGS.filter((b) => b.kind === 'banyan' || b.kind === 'blossom');
test('posts, fences and barrels never move the lens', () => {
  for (const kind of ['post', 'fence', 'barrel', 'toro']) {
    const b = BUILDINGS.find((x) => x.kind === kind && [...WALLS, ...TREES].every((w) => Math.hypot(w.x - x.x, w.z - x.z) > 6 + Math.hypot(w.half?.[0] ?? 0, w.half?.[2] ?? 0)))!;
    const { far, pace } = turn(lens(), beside(b, 0.3, 1.1));
    expect(Math.max(...far) - Math.min(...far), kind).toBeLessThan(1.2);
    expect(pace, kind).toBeLessThan(6);
  }
});

test('the lens stays out of a house and glides in before its wall', () => {
  const house = BUILDINGS.find((b) => b.kind === 'house')!;
  for (const gap of [0.6, 1.2, 2]) {
    const e = lens();
    let deep = -9;
    const { far, pace } = turn(e, beside(house, 0, house.half![2] + gap), () => (deep = Math.max(deep, inside(house, e.pos))));
    expect(deep, `${gap}`).toBeLessThan(0.05);
    expect(pace, `${gap}`).toBeLessThan(45);
    // On the free side it goes out all the way again.
    expect(Math.max(...far)).toBeGreaterThan(4);
  }
});

test('walking along a house and past its corner the lens never jumps', () => {
  const house = BUILDINGS.find((b) => b.kind === 'house')!;
  const [hx, , hz] = house.half!;
  // With some room, and pressed against the wall.
  for (const [gap, most] of [[0.55, 0.4], [0.21, 0.7]] as const) for (const to of [1, -1])
    for (const turns of [0, 0.4, -0.4]) {
      const e = lens();
      const at = beside(house, -to * (hx + 4), hz + gap);
      const end = beside(house, to * (hx + 4), hz + gap);
      const long = Math.hypot(end.x - at.x, end.z - at.z);
      const way = v3((end.x - at.x) / long, 0, (end.z - at.z) / long);
      e.yaw = Math.atan2(way.x, way.z);
      let was = 0;
      for (let i = 0; i < 60 + long * 15; i++) {
        if (i > 60) {
          at.x += way.x / 15;
          at.z += way.z / 15;
          at.y = terrain.ground(at.x, 6, at.z) + 0.55;
          e.yaw += turns * STEP;
        }
        e.update(nobody, terrain, [], at, STEP, 0, 0, 4, false);
        const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z);
        if (i > 60) expect(Math.abs(d - was), `${gap} ${to} ${turns} ${i}`).toBeLessThan(most);
        expect(inside(house, e.pos)).toBeLessThan(0.01);
        was = d;
      }
    }
});

test('looking up the lens keeps above the ground and the head of the bean in the picture', () => {
  const at = v3(-72, terrain.ground(-72, 6, 47) + 0.55, 47);
  for (const pitch of [0.2, 0.5, 0.8, 1.1, 1.4]) {
    const e = lens();
    e.pitch = pitch;
    for (let i = 0; i < 120; i++) e.update(nobody, terrain, [], at, STEP, 0, 0, 0, false);
    expect(e.pos.y - terrain.ground(e.pos.x, e.pos.y + 1, e.pos.z)).toBeGreaterThan(0.25);
    const top = v3(at.x - e.pos.x, at.y + 0.6 - e.pos.y, at.z - e.pos.z);
    const ahead = top.x * e.dir.x + top.y * e.dir.y + top.z * e.dir.z;
    const back = Math.hypot(top.x, top.z);
    if (back < 0.8) continue;
    expect(Math.atan2(top.y, back), `${pitch}`).toBeGreaterThan(pitch - 0.54);
    expect(ahead).toBeGreaterThan(0);
  }
});

test('the wheel goes in small steps near the bean, and into its eyes only when asked once more', () => {
  const e = lens();
  const rest = (s: number): void => {
    for (let t = 0; t < s; t += STEP) e.update(nobody, terrain, [], v3(-72, 3.55, 47), STEP, 0, 0, 0, false);
  };
  const from = e.zoom;
  e.wheel(1);
  expect(e.zoom - from).toBeLessThan(1);
  for (let i = 0; i < 40; i++) e.wheel(-1);
  expect(e.zoom).toBeGreaterThan(1.5);
  rest(0.5);
  e.wheel(-1);
  expect(e.zoom).toBe(0);
  for (let i = 0; i < 5; i++) e.wheel(1);
  expect(e.zoom).toBe(0);
  rest(0.5);
  for (let i = 0; i < 60; i++) e.wheel(0.5);
  expect(e.zoom).toBe(16);
  // Four steps halve the distance, as fingers do that come together by half.
  for (let i = 0; i < 4; i++) e.wheel(-1);
  expect(e.zoom).toBeGreaterThan(7);
  expect(e.zoom).toBeLessThan(9);
});
