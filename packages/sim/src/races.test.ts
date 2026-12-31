import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import { Bot } from './bots';
import { Game } from './game';
import { v3, type Vec } from './math';
import type { Player } from './players';
import { medalFor, RACES } from './races';
import { makeWorld } from './testkit';

/** Aims at the next ring; `how` sets the keys. Returns the time of the run, or nothing when it never got there. */
async function race(id: string, from: Vec, how: (p: Player, to: Vec, d: number) => void): Promise<{ g: Game; t?: number; far: number }> {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Đậu', 1);
  p.body.setTranslation(from, true);
  for (let i = 0; i < 20; i++) g.tick();
  const rings = RACES.find((r) => r.id === id)!.rings;
  let far = 0;
  for (let i = 0; i < 60 * 100 && !g.best[id]; i++) {
    const next = g.runs.get(1)?.next ?? 0;
    far = Math.max(far, next);
    const to = rings[next];
    const at = p.body.translation();
    const d = Math.hypot(to.x - at.x, to.z - at.z) || 1;
    p.input = { ...p.input, mx: (to.x - at.x) / d, mz: (to.z - at.z) / d, run: true };
    how(p, to, d);
    g.tick();
  }
  return { g, t: g.best[id]?.t, far };
}
const back = (id: string, m: number, up = 0.6): Vec => {
  const [a, b] = RACES.find((r) => r.id === id)!.rings;
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  return v3(a.x - ((b.x - a.x) / l) * m, a.y + up, a.z - ((b.z - a.z) / l) * m);
};

test('the hill race: running gets bronze at best, rolling gets gold', async () => {
  const run = await race('slope', back('slope', 4), () => {});
  const roll = await race('slope', back('slope', 4), (p) => (p.input.roll = true));
  const r = RACES[0];
  expect(run.t).toBeDefined();
  expect(medalFor(r, run.t!)).toBeLessThan(3);
  expect(medalFor(r, roll.t!)).toBe(3);
  expect(roll.g.xu).toBeGreaterThanOrEqual(120 + 200);
  expect(roll.g.best.slope.by).toBe('Đậu');
}, 30000);

test('the race to the fire island can be won with a lantern alone', async () => {
  const r = await race('fire', back('fire', 5), (p) => (p.input.jump = p.body.translation().x > 38.5 || (p.body.translation().x > 36 && p.grounded)));
  expect(r.t).toBeDefined();
  expect(medalFor(RACES[1], r.t!)).toBeGreaterThan(0);
}, 30000);

test('rolling down the peak and round the ice is worth gold', async () => {
  const r = await race('snow', back('snow', 3), (p) => (p.input.roll = true));
  expect(medalFor(RACES[3], r.t!)).toBe(3);
}, 30000);

test('swimming round the village is possible but earns nothing, the plain boat gets silver', async () => {
  const r = await race('sea', back('sea', 6, -0.6), () => {});
  expect(r.t).toBeDefined();
  expect(medalFor(RACES[2], r.t!)).toBe(0);
  const b = await Bot.at('boat');
  b.go(47, 1.6, 48);
  const c = b.stamp('boat', 53, 0, 50, 0);
  b.sit(c);
  b.run(1.5);
  b.steer(c, RACES[2].rings.map((o) => [o.x, o.z]), { near: 4, limit: 90, wide: 6 });
  expect(b.g.best.sea?.medal).toBe(2);
}, 60000);

test('the hot column leads up to the island in the clouds', async () => {
  const r = await race('cloud', v3(146, 34, -86), (p, _to, d) => {
    p.input.jump = true;
    // Eases off over a ring that is still above, to stay in the column.
    const k = Math.min(1, d / 2);
    p.input.mx *= k;
    p.input.mz *= k;
  });
  expect(r.t).toBeDefined();
  expect(medalFor(RACES[4], r.t!)).toBeGreaterThan(0);
}, 60000);

test('a second run pays only for a better medal, and leaving the town ends the run', async () => {
  const r = await race('snow', back('snow', 3), (p) => (p.input.roll = true));
  const { g } = r;
  const xu = g.xu;
  const p = g.world.players.get(1)!;
  p.input = { ...p.input, mx: 0, mz: 0, roll: false };
  const slow = RACES[3].rings;
  for (const o of slow) {
    p.body.setTranslation(o, true);
    p.body.setLinvel(v3(), true);
    for (let i = 0; i < 30; i++) g.tick();
  }
  expect(g.xu).toBe(xu);
  p.body.setTranslation(slow[0], true);
  for (let i = 0; i < 4; i++) g.tick();
  expect(g.runs.size).toBe(1);
  g.world.removePlayer(1);
  for (let i = 0; i < 4; i++) g.tick();
  expect(g.runs.size).toBe(0);
}, 30000);

test('a race does not start for somebody who brings goods, nor when they put them down in the ring', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  g.done.push('first');
  const p = g.world.addPlayer(1, 'Đậu', 1);
  expect(g.command(1, { c: 'accept', id: 'bridge' })).toBeUndefined();
  const id = g.active[0].items[0];
  const [ring] = RACES[0].rings;
  const pass = (x = ring.x): number => {
    for (let i = 0; i < 8; i++) {
      p.body.setTranslation(v3(x, ring.y + 0.4, ring.z), true);
      g.world.itemBody(p.carry)?.setTranslation(v3(x, ring.y + 1.5, ring.z), true);
      g.tick();
    }
    return g.runs.size;
  };
  g.world.hold(p, id);
  expect(pass()).toBe(0);
  expect(p.carry).toBe(id);
  g.world.letGo(p);
  expect(pass()).toBe(0);
  // A crate for a customer is work as well.
  expect(pass(ring.x + 20)).toBe(0);
  const crate = g.world.spawnItem('pack', v3(ring.x, ring.y + 1, ring.z));
  crate.load = { mat: 'riceball', n: 10 };
  g.world.hold(p, crate.id);
  expect(pass()).toBe(0);
  g.world.removeItem(crate.id);
  expect(pass(ring.x + 20)).toBe(0);
  // Who comes back with empty hands races.
  expect(pass()).toBe(1);
});

test('whoever leaves the course is no longer in the race, and somebody who only passed the first ring hears nothing of it', async () => {
  await makeWorld();
  const g = new Game(RAPIER);
  const p = g.world.addPlayer(1, 'Đậu', 1);
  const rings = RACES.find((r) => r.id === 'sea')!.rings;
  const go = (to: Vec): void => {
    p.body.setTranslation(to, true);
    p.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    for (let i = 0; i < 4; i++) g.tick();
  };
  const told = (): number => g.notes.filter((n) => n.text.includes('rời đường đua')).length;
  go(rings[0]);
  expect(g.runs.get(1)?.next).toBe(1);
  // A few steps back are still on the way.
  go(v3(rings[0].x - 8, rings[0].y, rings[0].z));
  expect(g.runs.has(1)).toBe(true);
  go(v3(rings[0].x - 25, rings[0].y, rings[0].z));
  expect(g.runs.has(1)).toBe(false);
  // Neither does it wait for somebody who sits down to fish beside the first ring.
  go(rings[0]);
  go(v3(rings[0].x + 7, 4, rings[0].z));
  expect(g.runs.has(1)).toBe(true);
  g.world.time += 60;
  go(v3(rings[0].x + 7, 4, rings[0].z));
  expect(g.runs.has(1)).toBe(false);
  expect(told()).toBe(0);
  go(rings[0]);
  go(rings[1]);
  expect(g.runs.get(1)?.next).toBe(2);
  go(v3(rings[1].x - 130, 4, rings[1].z));
  expect(g.runs.has(1)).toBe(false);
  expect(told()).toBe(1);
});
