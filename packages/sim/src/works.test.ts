import { expect, test } from 'vitest';
import { Builder } from './builder';
import type { Construct, Part } from './construct';
import type { Game } from './game';
import { go, start, wait } from './stallkit';
import { drop, find } from './testkit';

interface Factory {
  g: Game;
  con: Construct;
  stove: Part;
  packer: Part;
  stall: Part;
  /** Switches the stove and the packing machine. */
  fire: Part;
  packs: Part;
}
/** Rice on the stove, crates out of the packing machine, over a belt, onto the counter. */
async function factory(road: 'belt' | 'wood' = 'belt'): Promise<Factory> {
  const g = await start();
  const b = new Builder();
  b.box('foundation', -3, 0, -1, 5, 0, 1);
  b.box('wood', 0, 1, -1, 0, 1, 0);
  const stove = b.put('stove', -2, 1, 0);
  const packer = b.put('packer', 0, 2, 0, { yaw: 1 });
  const fire = b.put('lever', -2, 1, 1);
  const packs = b.put('lever', 0, 2, -1);
  for (const x of [1, 2, 3]) b.put(road, x, 1, 0, { yaw: 1 });
  b.put('stall', 5, 1, 0);
  b.put('battery', -1, 1, 0);
  b.wire(fire, stove);
  b.wire(packs, packer);
  const con = drop(g.world, b.con, -144, Math.round(g.world.terrain.at(-72, 34) / 0.5) + 1, 68, true);
  go(g, g.world.machines.get(con.id)!.posOf(find(con, 'stove')));
  const at = (p: Part): Part => con.parts.find((q) => q.x === p.x && q.y === p.y && q.z === p.z)!;
  return { g, con, stove: at(stove), packer: at(packer), stall: find(con, 'stall'), fire: at(fire), packs: at(packs) };
}
const crates = (g: Game): number => [...g.world.items.values()].filter((i) => i.load).length;

test('a stove with a signal goes on with the last dish until the store runs out, and starts again by itself', async () => {
  const { g, con, stove, fire } = await factory();
  g.bag = { rice: 13, water: 9, wood: 9 };
  fire.on = true;
  wait(g, 20);
  // Nothing has been cooked here yet, so there is nothing to go on with.
  expect(g.bag.riceball ?? 0).toBe(0);
  fire.on = false;
  g.command(1, { c: 'mix', con: con.id, part: stove.id, mix: { rice: 4, water: 2 }, heat: 'boil' });
  expect(g.bag.riceball).toBe(4);
  wait(g, 20);
  expect(g.bag.riceball).toBe(4);
  fire.on = true;
  wait(g, 14);
  // Two portions at a time, as they were put in by hand.
  expect(g.bag).toMatchObject({ rice: 1, riceball: 12 });
  g.notes = [];
  wait(g, 60);
  expect(g.bag).toMatchObject({ rice: 1, riceball: 12, wood: 6 });
  expect(g.notes.filter((n) => n.text.includes('Bếp nấu'))).toHaveLength(1);
  g.give({ rice: 1 });
  wait(g, 2);
  // One portion is better than waiting for two.
  expect(g.bag.rice ?? 0).toBe(0);
  expect(g.bag.riceball).toBe(14);
});

test('a packing machine fills crates while there is room in front of it, and a belt takes them to the counter', async () => {
  const { g, con, packer, stall, packs } = await factory();
  g.bag = { riceball: 45 };
  packs.on = true;
  wait(g, 8);
  // Nobody has said what to pack.
  expect(crates(g)).toBe(0);
  g.command(1, { c: 'choose', con: con.id, part: packer.id, mat: 'riceball' });
  expect(packer.good).toBe('riceball');
  wait(g, 24);
  expect(crates(g)).toBe(0);
  expect(g.bag.riceball).toBe(5);
  // A few have been sold by now.
  expect(stall.stock?.riceball).toBeGreaterThan(30);
});

test('a crate that still stands in front holds the next one back', async () => {
  const { g, packer, packs } = await factory('wood');
  g.bag = { riceball: 45 };
  packer.good = 'riceball';
  packs.on = true;
  wait(g, 30);
  expect(crates(g)).toBe(1);
  expect(g.bag.riceball).toBe(35);
  g.world.removeItem([...g.world.items.values()].find((i) => i.load)!.id);
  // Whoever took it has time to get clear.
  wait(g, 3);
  expect(crates(g)).toBe(0);
  wait(g, 2);
  expect(crates(g)).toBe(1);
  expect(g.bag.riceball).toBe(25);
});
