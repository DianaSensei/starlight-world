import { expect, test } from 'vitest';
import { toBlueprint } from './blueprint';
import { Bot } from './bots';
import { Builder } from './builder';
import { ZONES } from './town';

test('a packing station and a pilotless plane serve a regular customer over the sea, and nobody lifts a finger', async () => {
  const b = await Bot.at('ghost');
  const w = b.g.world;
  const ring = ZONES.village;
  // A beacon in the ring of the customer.
  b.go(ring.x + 3, ring.y + 1, ring.z + 3);
  const flag = new Builder();
  flag.put('foundation', 0, 0, 0);
  flag.put('beacon', 0, 1, 0, { cfg: 1 });
  b.cmd({ c: 'stamp', plan: toBlueprint(flag.con, 'Cờ', []), x: ring.x * 2, y: ring.y * 2, z: ring.z * 2, yaw: 0 });
  b.cmd({ c: 'live', con: [...w.constructs.values()].at(-1)!.id, on: true });
  // Both machines at home, the way they come out of the book of plans.
  b.go(-70, 3.8, 32);
  const shop = b.stamp('works', -72, 3.75, 38, 0);
  shop.parts.find((p) => p.kind === 'packer')!.good = 'friedrice';
  b.g.bag.friedrice = 200;
  b.cmd({ c: 'live', con: shop.id, on: true });
  b.go(-70, 3.8, 48);
  const plane = b.stamp('ferry', -66, 4.75, 46, 0);
  b.cmd({ c: 'live', con: plane.id, on: true });
  // Three crates a day.
  const day = (b.g.regulars.village = { on: true, grade: 2, days: 0, got: 0, day: -1 });
  b.run(420, () => day.days > 0);
  expect(day.days).toBe(1);
  // The belt has not pushed anything off, and the batteries were filled again at home.
  const crates = [...w.items.values()].filter((i) => i.load && !i.fixed && Math.hypot(w.itemPos(i.id).x + 72, w.itemPos(i.id).z - 38) < 12);
  expect(crates.length).toBeGreaterThan(0);
  for (const i of crates) expect(Math.abs(w.itemPos(i.id).z - 38.25)).toBeLessThan(0.6);
  expect(w.machines.get(plane.id)!.stored).toBeGreaterThan(1800);
  expect(b.log).toEqual([]);
}, 60000);
