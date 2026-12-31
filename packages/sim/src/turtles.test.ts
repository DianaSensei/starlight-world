import { expect, test } from 'vitest';
import { Builder } from './builder';
import { Bot } from './bots';
import { v3 } from './math';
import { DAY_SECONDS, hourAt } from './terrain';
import { drop } from './testkit';
import { NEST } from './town';
import { HATCH } from './turtles';

/** Puts the clock to an hour, always forward. */
function clock(b: Bot, hour: number): void {
  const w = b.g.world;
  w.time += ((((hour - hourAt(w.time)) % 24) + 24) % 24) * (DAY_SECONDS / 24);
}
/** A bean on the sandbar, just after dark. */
async function dusk(): Promise<Bot> {
  const b = await Bot.at('great');
  b.me.body.setTranslation(v3(NEST.x - 4, NEST.y + 1.2, NEST.z + 1), true);
  clock(b, 19.5);
  return b;
}
const turtles = (b: Bot): number[] => [...b.g.world.items.values()].filter((i) => i.kind === 'turtle').map((i) => i.id);

test('left alone they crawl towards the town and end up at the stakes', async () => {
  const b = await dusk();
  b.run(75);
  expect(turtles(b)).toHaveLength(HATCH);
  expect(b.g.clutch.safe).toBe(0);
  for (const id of turtles(b)) {
    const p = b.g.world.itemPos(id);
    expect(Math.hypot(p.x - NEST.x, p.z - NEST.z), `turtle ${id}`).toBeGreaterThan(5);
    expect(p.z, `turtle ${id}`).toBeLessThan(NEST.z);
    expect(p.y).toBeGreaterThan(0.6);
  }
  // At first light they dig in, and nothing hatches twice.
  clock(b, 5);
  b.run(2);
  expect(turtles(b)).toHaveLength(0);
  expect(b.g.state().brood).toBeUndefined();
});

test('a lamp in the shallows shows them the sea, and the town pays for all of them once', async () => {
  const b = await dusk();
  lamp(b, 0, 13.4);
  const xu = b.g.xu;
  b.run(75);
  expect(b.g.clutch.safe).toBe(HATCH);
  expect(b.g.found).toEqual(expect.arrayContaining(['turtles', 'turtles2']));
  expect(turtles(b)).toHaveLength(0);
  const paid = b.g.xu - xu;
  expect(paid).toBeGreaterThanOrEqual(HATCH * 6);
  clock(b, 5);
  b.run(2);
  expect(b.g.xu - xu).toBe(paid);
});

/** A lamp by itself, so far east and south of the nest, m. */
function lamp(b: Bot, x: number, z: number): void {
  const k = new Builder(v3());
  k.put('foundation', 0, 0, 0);
  k.put('battery', 0, 1, 0);
  k.put('lamp', 0, 2, 0);
  drop(b.g.world, k.con, Math.round((NEST.x + x) * 2), -2, Math.round((NEST.z + z) * 2));
}

// Where the map tells people to put it, and a little to both sides of that.
test.each([0, -5, 5])('a lamp by the water %i m to the side calls back those that are at the stakes already', async (x) => {
  const b = await dusk();
  b.run(60);
  expect(b.g.clutch.safe).toBe(0);
  for (const id of turtles(b)) expect(b.g.world.itemPos(id).z).toBeLessThan(NEST.z);
  lamp(b, x, 13.4);
  b.run(90);
  expect(b.g.clutch.safe).toBe(HATCH);
});

test('one that is carried to the water swims off as well', async () => {
  const b = await dusk();
  b.run(6);
  const [id] = turtles(b);
  const at = b.g.world.itemPos(id);
  b.me.body.setTranslation(v3(at.x + 0.6, at.y + 0.6, at.z), true);
  b.run(0.2);
  b.cmd({ c: 'grab', item: id });
  expect(b.me.carry).toBe(id);
  const walk = (mz: number): void => void (b.me.input = { ...b.me.input, mx: 0, mz });
  b.run(12, () => {
    const done = b.me.body.translation().z > NEST.z + 13.4;
    walk(done ? 0 : 1);
    return done;
  });
  // In the arms it is not off yet.
  b.run(1);
  expect(b.me.carry).toBe(id);
  expect(b.g.clutch.free.has(id)).toBe(false);
  b.g.world.letGo(b.me);
  b.run(2);
  expect(b.g.clutch.free.has(id)).toBe(true);
  expect(b.g.state().brood!.safe).toBe(1);
  b.run(8);
  expect(b.g.world.items.has(id)).toBe(false);
});
