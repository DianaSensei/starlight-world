import { expect, test } from 'vitest';
import { Bot } from './bots';
import type { CargoKind } from './cargo';
import type { Construct } from './construct';
import { find, v3 } from './testkit';
import type { Vec } from './math';

/** The catapult on open ground, its arm at rest, and the middle of its cup. */
async function start(): Promise<{ b: Bot; c: Construct; cup: Vec }> {
  const b = await Bot.at('heavy');
  b.g.sandbox = true;
  b.go(-72, 3.7, 40);
  const c = b.stamp('sling', -70, 3, 42);
  b.run(1);
  const h = find(c, 'hinge');
  const floor = c.parts.find((p) => p.x === h.x - 7 && p.y === h.y && p.z === h.z + 1)!;
  return { b, c, cup: b.g.world.machines.get(c.id)!.posOf(floor) };
}
const pull = (b: Bot, c: Construct): void => b.cmd({ c: 'use', con: c.id, part: find(c, 'lever').id });

test.each<[CargoKind, number]>([['crate', 9], ['melon', 9], ['eggs', 9]])('the catapult throws %s', async (kind, far) => {
  const { b, c, cup } = await start();
  const n = c.parts.length;
  const it = b.g.world.spawnItem(kind, v3(cup.x, cup.y + 0.6, cup.z)).id;
  b.run(1);
  b.go(cup.x + 0.2, cup.y + 0.6, cup.z + 1.2);
  pull(b, c);
  let land = 0;
  b.run(4, (t) => {
    const p = b.g.world.itemBody(it)?.translation();
    if (!p) return true;
    if (!land && t > 0.8 && p.y < 3.6) land = p.x - cup.x;
  });
  expect(land).toBeGreaterThan(far);
  expect(c.parts.length).toBe(n);
  expect(b.log.filter((l) => l.includes('break'))).toEqual([]);
}, 30000);

test('a bean climbs into the cup, pulls the lever and throws itself', async () => {
  const { b, c, cup } = await start();
  b.go(cup.x + 2, 3.9, cup.z + 1.1);
  const me = b.me;
  // Up the steps, then across into the cup.
  Object.assign(me.input, { mx: -1, mz: 0 });
  b.run(3, () => me.body.translation().x < cup.x - 0.1);
  Object.assign(me.input, { mx: 0, mz: -1 });
  // Too far on purpose: the rail stops the bean.
  b.run(1.5);
  Object.assign(me.input, { mz: 0 });
  b.run(0.5);
  const at = { ...me.body.translation() };
  expect(at.y - cup.y).toBeGreaterThan(0.6);
  pull(b, c);
  b.run(4, () => !!b.g.stats.toss);
  expect(b.g.stats.toss).toBeGreaterThan(10);
}, 30000);
