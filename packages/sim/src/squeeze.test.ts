import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Game } from './game';
import { v3, type Vec } from './math';
import { PLAYER_RADIUS, PLAYER_STAND } from './players';
import { makeWorld } from './testkit';

/** Open ground on the workshop island. */
const O = v3(-72, 3, 40);
async function square(...walls: readonly { at: Vec; half: Vec }[]) {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Đậu', 1);
  for (const c of walls) g.world.addStatic(c.at, c.half);
  /** Walks or runs that way for some seconds, and tells where that leads. */
  const go = (x: number, z: number, s: number, fast = false): Vec => {
    Object.assign(p.input, { mx: x, mz: z, run: fast });
    for (let i = 0; i < s * 60; i++) g.tick();
    return { ...p.body.translation() };
  };
  const put = (x: number, y: number, z: number): void => {
    p.body.setTranslation(v3(x, y, z), true);
    p.body.setLinvel(v3(), true);
  };
  return { g, go, put };
}
/** Two walls along the way, that far apart. */
const gap = (wide: number, high = 0.5) => [-1, 1].map((s) => ({ at: v3(O.x + 0.5, O.y + high, O.z + s * (wide / 2 + 0.5)), half: v3(0.5, high, 0.5) }));

test.each([0.45, 0.48, 0.5, 0.51])('nobody gets stuck in a gap of %f m, whether they run into it or fall into it', async (wide) => {
  const t = await square(...gap(wide));
  for (const fast of [false, true]) for (const side of [-0.1, 0, 0.07]) {
    t.put(O.x - 2.5, O.y + PLAYER_STAND, O.z + side);
    const a = t.go(1, 0, 1.6, fast);
    // Squirmed through to the other side: from there it goes on instead of back.
    const on = a.x > O.x + 1 ? 1 : -1;
    const b = t.go(on, 0, 1.2);
    expect((b.x - a.x) * on, `${fast ? 'runs' : 'walks'}, ${side} m beside the middle`).toBeGreaterThan(1);
  }
  for (const side of [-0.06, 0, 0.03]) {
    t.put(O.x + 0.4, O.y + 2, O.z + side);
    const a = t.go(0, 0, 1);
    const b = t.go(-1, 0, 1);
    expect(a.x - b.x, `falls, ${side} m beside the middle`).toBeGreaterThan(1);
  }
  t.g.world.dispose();
}, 30000);

test('between the seafood stall of the market and the barrel beside it there is a way back', async () => {
  const t = await square();
  // Straight at the old fisherman across the water, as the guide points.
  const [x, z] = [0.9887, 0.15];
  for (const from of [49.1, 49.2, 49.3, 49.4]) {
    t.put(28, 3.62, from);
    const a = t.go(x, z, 1.5, true);
    const b = t.go(-x, -z, 1);
    expect(a.x - b.x, `from ${from}`).toBeGreaterThan(2);
  }
  t.g.world.dispose();
}, 30000);

test('a wall, a corner and a gap far too narrow still stop everybody', async () => {
  const wall = { at: v3(O.x + 0.5, 4, O.z), half: v3(0.5, 1, 3) };
  const inner = { at: v3(O.x - 2, 4, O.z + 1.5), half: v3(2, 1, 0.5) };
  const t = await square(wall, inner);
  t.put(O.x - 1.5, O.y + PLAYER_STAND, O.z - 1);
  expect(t.go(1, 0, 3, true).x).toBeLessThan(O.x - PLAYER_RADIUS + 0.03);
  const c = t.go(0.7, 0.7, 3, true);
  expect(c.x).toBeLessThan(O.x - PLAYER_RADIUS + 0.03);
  expect(c.z).toBeLessThan(O.z + 1 - PLAYER_RADIUS + 0.03);
  t.g.world.dispose();
  const n = await square(...gap(0.4));
  for (const side of [-0.1, 0, 0.07]) {
    n.put(O.x - 2.5, O.y + PLAYER_STAND, O.z + side);
    expect(n.go(1, 0, 3, true).x).toBeLessThan(O.x + 0.3);
  }
  n.g.world.dispose();
}, 30000);
