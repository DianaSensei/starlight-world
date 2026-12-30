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

/** Flies for so many seconds, lets go of the stick and tells how fast the machine still goes five seconds later, m/s. */
async function coasts(kind: 'drone' | 'lifter', secs: number, turn: number, core = false): Promise<number> {
  const drone = kind === 'drone';
  const b = await Bot.at(drone ? 'eggs' : 'great');
  b.go(drone ? 29 : -70, drone ? 25 : 5.5, drone ? -60 : 38);
  const c = drone ? b.stamp(kind, 26, 24, -58, 0) : b.stamp(kind, -73, 4.5, 40, 0);
  b.sit(c);
  const at = b.pos(c);
  if (core) b.g.world.fix(b.g.world.spawnItem('core', { x: at.x, y: at.y + 2, z: at.z }).id, c.id, c.parts.find((p) => p.kind === 'clamp')!.id, true);
  b.run(10, () => drive(b.me, { act: 1 }));
  b.run(secs, () => drive(b.me, { fwd: 1, turn }));
  b.run(4.5, () => drive(b.me, {}));
  const from = b.pos(c);
  b.run(0.5, () => drive(b.me, {}));
  const to = b.pos(c);
  return Math.hypot(to.x - from.x, to.z - from.z) / 0.5;
}

test('whoever lets go of the stick stops soon, with a lamp core in the clamp and out of a circle too', async () => {
  expect(await coasts('lifter', 6, 0, true)).toBeLessThan(1);
  expect(await coasts('lifter', 10, 0)).toBeLessThan(1);
  expect(await coasts('drone', 10, 1)).toBeLessThan(1);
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

/** How far a machine gets with taps on the stick, each so long and so often, s; the last thing it does is to stop. */
async function taps(kind: 'drone' | 'lifter', on: number, every: number, n: number): Promise<number> {
  const drone = kind === 'drone';
  const b = await Bot.at(drone ? 'eggs' : 'great');
  b.go(drone ? 29 : -70, drone ? 25 : 5.5, drone ? -60 : 38);
  const c = drone ? b.stamp(kind, 26, 24, -58, 0) : b.stamp(kind, -73, 4.5, 40, 0);
  b.sit(c);
  b.run(4, () => drive(b.me, { act: 1 }));
  b.run(3, () => drive(b.me, {}));
  const from = b.pos(c);
  b.run(every * n, (t) => drive(b.me, { fwd: t % every < on ? 1 : 0 }));
  b.run(4, () => drive(b.me, {}));
  const to = b.pos(c);
  return Math.hypot(to.x - from.x, to.z - from.z);
}
test.each(['drone', 'lifter'] as const)('a tap on the stick brings a %s closer, the longer the further', async (kind) => {
  const short = await taps(kind, 0.12, 0.5, 1);
  const long = await taps(kind, 0.3, 0.7, 1);
  // It was 4 cm: whoever did as they were told, "từng cái ngắn", stayed where they were.
  expect(short).toBeGreaterThan(0.3);
  expect(long).toBeGreaterThan(short + 0.3);
  expect(await taps(kind, 0.7, 1, 1)).toBeLessThan(2.5);
  expect(await taps(kind, 0.18, 0.5, 12)).toBeGreaterThan(4);
}, 60000);
