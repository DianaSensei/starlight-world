import { expect, test } from 'vitest';
import { toBlueprint } from './blueprint';
import { Bot } from './bots';
import { Builder } from './builder';
import { v3 } from './math';
import { stepOf } from './regulars';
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
  // A star that fell in the night lies under the deck, right below the beacon at home: it is nothing to come down for.
  const home = w.machines.get(shop.id)!.posOf(shop.parts.find((p) => p.kind === 'beacon')!);
  w.spawnItem('star', v3(home.x, home.y - 1, home.z));
  const memory = plane.parts.find((p) => p.kind === 'memory')!;
  const trips: boolean[] = [];
  let out = false;
  let lowest = 9;
  b.run(420, () => {
    const m = w.machines.get(plane.id)!;
    lowest = Math.min(lowest, ...plane.parts.map((p) => m.posOf(p).y));
    if (!!memory.on === out) return false;
    out = !!memory.on;
    if (out) trips.push([...w.items.values()].some((i) => i.fixed?.c === plane.id));
    return trips.length > 3;
  });
  expect(day.days).toBe(1);
  // It never leaves home without a crate, and stands on the quay out there and not in the water beside it.
  expect(trips).toEqual([true, true, true, true]);
  expect(lowest).toBeGreaterThan(0.5);
  // The belt has not pushed anything off, and the batteries were filled again at home.
  const crates = [...w.items.values()].filter((i) => i.load && !i.fixed && Math.hypot(w.itemPos(i.id).x + 72, w.itemPos(i.id).z - 38) < 12);
  expect(crates.length).toBeGreaterThan(0);
  for (const i of crates) expect(Math.abs(w.itemPos(i.id).z - 38.25)).toBeLessThan(0.6);
  expect(w.machines.get(plane.id)!.stored).toBeGreaterThan(1800);
  expect(b.log).toEqual([]);
}, 60000);

// Up the hill, into the cold, over the lava and to the island in the clouds.
test.each(['hill', 'frost', 'forge', 'sky'])('the same two machines find their way to the customer of %s, and wait for a flag before they leave', async (place) => {
  const b = await Bot.at('ghost');
  const w = b.g.world;
  const ring = ZONES[place];
  const { mat } = stepOf(place, 2);
  b.go(-70, 3.8, 32);
  const shop = b.stamp('works', -72, 3.75, 38, 0);
  shop.parts.find((p) => p.kind === 'packer')!.good = mat;
  const plane = b.stamp('ferry', -66, 4.75, 46, 0);
  b.cmd({ c: 'live', con: plane.id, on: true });
  const holds = (): boolean => [...w.items.values()].some((i) => i.fixed?.c === plane.id);
  const at = () => w.machines.get(plane.id)!.posOf(plane.parts[0]);
  b.run(40);
  expect(holds()).toBe(true);
  expect(Math.hypot(at().x + 72, at().z - 38)).toBeLessThan(4);
  // The flag stands by itself, the way somebody puts it down by hand.
  b.go(ring.x + 3, ring.y + 1, ring.z + 3);
  b.cmd({ c: 'place', kind: 'beacon', con: 0, x: ring.x * 2, y: ring.y * 2, z: ring.z * 2, dir: 2, yaw: 0, paint: 0 });
  const day = (b.g.regulars[place] = { on: true, grade: 2, days: 0, got: 0, day: -1 });
  expect(b.run(100, () => day.got > 0)).toBeLessThan(90);
  expect(b.g.found).toContain('auto');
  expect(b.log).toEqual([]);
}, 60000);
