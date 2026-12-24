import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Builder } from './builder';
import { Game } from './game';
import { dist, v3, type Vec } from './math';
import type { Player } from './players';
import { drop, makeWorld } from './testkit';
import { BUILDINGS } from './town';

/** A bean with goods in its arms on the yard, and a brick wall four metres ahead of it, as wide as asked for. */
async function before(kind: 'crate' | 'pig' | 'pho', wide: number, off = 0): Promise<{ g: Game; p: Player; id: number; wall: number; ticks: (secs: number) => void }> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.sandbox = true;
  const p = g.world.addPlayer(1, 'Đậu', 1);
  const b = new Builder();
  b.box('foundation', 0, 0, 0, wide - 1, 0, 0);
  b.box('brick', 0, 1, 0, wide - 1, 4, 0);
  drop(g.world, b.con, -144 - Math.floor(wide / 2) + off, 6, 88);
  p.body.setTranslation(v3(-71.75, 3.7, 40.4), true);
  const it = g.world.spawnItem(kind, v3(-71.75, 3.5, 41.2)).id;
  p.input.yaw = 0;
  g.world.hold(p, it);
  const ticks = (secs: number): void => {
    for (let i = 0; i < secs * 60; i++) g.tick();
  };
  ticks(0.7);
  return { g, p, id: it, wall: 44, ticks };
}
const apart = (g: Game, p: Player, id: number): Vec => {
  const [c, me] = [g.world.itemPos(id), p.body.translation()];
  return v3(c.x - me.x, c.y - me.y, c.z - me.z);
};

test.each(['crate', 'pig', 'pho'] as const)('%s before a wall stays before the bean, not inside it', async (kind) => {
  for (const run of [false, true]) for (const pitch of [0, -0.6]) {
    const { g, p, id, wall, ticks } = await before(kind, 7);
    Object.assign(p.input, { mz: 1, run, pitch });
    ticks(2.2);
    const d = apart(g, p, id);
    expect(d.z, `${run} ${pitch}`).toBeGreaterThan(0.36);
    expect(g.world.itemPos(id).z).toBeLessThan(wall);
    expect(p.carry).toBe(id);
    // Set down right there, it gets to the spot at once.
    p.input.mz = 0;
    ticks(0.3);
    const [c, me] = [g.world.itemPos(id), p.body.translation()];
    const spot = v3(me.x, me.y - 0.62 + 0.23, c.z);
    g.command(1, { c: 'drop', at: spot });
    let steps = 0;
    while (p.carry && steps < 90) {
      g.tick();
      steps++;
    }
    expect(steps, `${run} ${pitch}`).toBeLessThan(30);
    ticks(0.6);
    expect(dist(g.world.itemPos(id), spot), `${run} ${pitch}`).toBeLessThan(0.15);
  }
}, 20000);

test('nor do the houses of the town push goods into the bean', async () => {
  const { g, p, id, ticks } = await before('crate', 1);
  const house = BUILDINGS.find((b) => b.kind === 'house')!;
  const n = v3(Math.sin(house.yaw), 0, Math.cos(house.yaw));
  p.body.setTranslation(v3(house.x + n.x * (house.half![2] + 1.6), house.y + 0.7, house.z + n.z * (house.half![2] + 1.6)), true);
  g.world.hold(p, g.world.spawnItem('crate', v3(house.x + n.x * (house.half![2] + 0.8), house.y + 0.8, house.z + n.z * (house.half![2] + 0.8))).id);
  p.input.yaw = house.yaw + Math.PI;
  ticks(0.4);
  Object.assign(p.input, { mx: -n.x, mz: -n.z });
  ticks(1.2);
  expect(p.carry).toBeGreaterThan(id);
  const d = apart(g, p, p.carry);
  expect(-(d.x * n.x + d.z * n.z)).toBeGreaterThan(0.36);
});

test('a bean that turns to the wall with goods in its arms steps back to make room for them', async () => {
  const { g, p, id, ticks } = await before('crate', 7);
  p.body.setTranslation(v3(-71.75, 3.7, 43.68), true);
  p.input.yaw = Math.PI / 2;
  ticks(0.6);
  expect(p.body.translation().z).toBeGreaterThan(43.6);
  p.input.yaw = 0;
  ticks(0.9);
  expect(apart(g, p, id).z).toBeGreaterThan(0.36);
  expect(Math.abs(p.body.linvel().z)).toBeLessThan(0.1);
});

test('a post beside the way does not stop the bean, and goods it holds up go round it to their spot', async () => {
  const { p, id, ticks } = await before('crate', 1, 1);
  Object.assign(p.input, { mz: 1, run: true });
  ticks(1.6);
  expect(p.body.translation().z).toBeGreaterThan(46);
  expect(p.carry).toBe(id);
});

test('goods held up by a post on the way to their spot go round it, when the arms could', async () => {
  const { g, p, id, ticks } = await before('crate', 1, 1);
  // Walks up to the post with the crate at its side, and that stands right before it.
  Object.assign(p.input, { yaw: Math.PI / 2, mz: 1 });
  for (let i = 0; i < 90 && p.body.translation().z < 43.35; i++) g.tick();
  p.input.mz = 0;
  ticks(0.3);
  expect(g.world.itemPos(id).x).toBeGreaterThan(-71.3);
  const spot = v3(-71.8, 3.24, 44.6);
  g.command(1, { c: 'drop', at: spot });
  let steps = 0;
  while (p.carry && steps < 90) {
    g.tick();
    steps++;
  }
  expect(steps).toBeLessThan(46);
  ticks(0.6);
  expect(dist(g.world.itemPos(id), spot)).toBeLessThan(0.15);
});
