import { expect, test } from 'vitest';
import { Bot } from './bots';
import { drive } from './testkit';

type Stick = (t: number) => { fwd?: number; turn?: number; act?: number };

/** Flies the ready-made drone with two baskets of eggs aboard and tells how far below its height it dropped, m. */
async function drop(stick: Stick): Promise<number> {
  const b = await Bot.at('eggs');
  b.go(26, 25, -60);
  const c = b.stamp('drone', 26, 24, -58, 0);
  b.sit(c);
  for (const [k, id] of b.items().entries()) b.g.world.fix(id, c.id, c.parts.filter((p) => p.kind === 'icebox')[k].id, true);
  b.run(14, () => drive(b.me, { act: 1 }));
  const from = b.pos(c).y;
  let low = from;
  b.run(12, (t) => {
    drive(b.me, stick(t));
    low = Math.min(low, b.pos(c).y);
  });
  return from - low;
}

test.each<[string, number, Stick]>([
  ['hovering', 2, () => ({})],
  ['full ahead', 5, () => ({ fwd: 1 })],
  ['full ahead in a circle', 5, () => ({ fwd: 1, turn: 1 })],
  ['ahead and back in haste while climbing', 3, (t) => ({ fwd: Math.floor(t / 0.3) % 2 ? 1 : -1, act: 1 })],
  ['a full stop while climbing', 1, (t) => ({ fwd: t < 5 ? 1 : -1, act: 1 })],
])('a loaded drone keeps its height: %s', async (_name, most, stick) => {
  expect(await drop(stick)).toBeLessThan(most);
}, 30000);

test('a loaded drone takes off with the stick pushed right away', async () => {
  const b = await Bot.at('eggs');
  b.go(26, 25, -60);
  const c = b.stamp('drone', 26, 24, -58, 0);
  b.sit(c);
  for (const [k, id] of b.items().entries()) b.g.world.fix(id, c.id, c.parts.filter((p) => p.kind === 'icebox')[k].id, true);
  const from = b.pos(c);
  b.run(10, () => drive(b.me, { act: 1, fwd: 1 }));
  const to = b.pos(c);
  expect(to.y - from.y).toBeGreaterThan(8);
  expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(15);
}, 30000);

test('a machine left alone in the air stays over its spot', async () => {
  const b = await Bot.at('great');
  b.go(-70, 3.8, 40);
  const c = b.stamp('lifter', -73, 4.5, 40, 0);
  b.sit(c);
  b.run(5, () => drive(b.me, { act: 1 }));
  b.run(4, () => drive(b.me, {}));
  const from = b.pos(c);
  let far = 0;
  b.run(20, () => {
    drive(b.me, {});
    const p = b.pos(c);
    far = Math.max(far, Math.hypot(p.x - from.x, p.z - from.z));
  });
  expect(far).toBeLessThan(1.6);
}, 30000);
