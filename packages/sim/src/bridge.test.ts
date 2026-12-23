import { expect, test } from 'vitest';
import { Bot } from './bots';
import { hasFoundation, type Part } from './construct';
import { v3 } from './math';
import { bridgeDeck, cartOver, spare, WALKER, weakSpot } from './structure';

const across = [77, 78, 79, 80, 81, 82, 83, 84];

// The forecast shown while building has to agree with a real cart: 1 is where joints begin to break.
test.concurrent.each([
  { name: 'no pier', piers: [], holds: false },
  { name: 'one pier in the middle', piers: [[-61, 80]], holds: true },
  // The forecast is a little stricter than a cart on its way: two cells further in it would warn, and the bridge just hold.
  { name: 'a wall of piers off the middle', piers: across.map((z) => [-57, z]), holds: false },
  { name: 'two rows of three', piers: [-64, -58].flatMap((x) => [78, 80, 83].map((z) => [x, z])), holds: true },
])('a loaded cart on a bridge with $name', async ({ piers, holds }) => {
  const b = await Bot.at('cart');
  b.go(-34, 3.8, 41);
  b.g.sandbox = true;
  const row = (kind: 'wood' | 'foundation', y: number, x0: number, z0: number, x1: number, z1: number): void => b.cmd({ c: 'row', kind, con: 0, x: x0, y, z: z0, dir: 2, yaw: 0, paint: 0, to: { x: x1, y, z: z1 } });
  row('foundation', 5, -68, 77, -68, 84);
  row('foundation', 5, -54, 77, -54, 84);
  row('wood', 5, -67, 77, -61, 84);
  row('wood', 5, -60, 77, -55, 84);
  for (const [x, z] of piers) row('foundation', 4, x, z, x, z);
  b.g.sandbox = false;
  const con = [...b.g.world.constructs.values()].find(hasFoundation)!;
  const deck = con.parts.filter((p) => p.kind !== 'foundation');
  const n = con.parts.length;
  expect(n).toBe(120 + piers.length);
  expect(cartOver(con.parts, deck) < 1).toBe(holds);
  expect(weakSpot(con.parts, deck) === null).toBe(holds);
  if (holds) expect(spare(con.parts, deck).kg).toBeGreaterThan(WALKER);
  // Three metres are too narrow for its wheels.
  const side = Math.min(...deck.map((p) => p.z));
  expect(cartOver(con.parts, deck.filter((p) => p.z < side + 6))).toBe(Infinity);

  const c = b.stamp('cart', -73, 3, 36, 0);
  b.sit(c);
  const m = b.g.world.machines.get(c.id)!;
  for (const [k, id] of b.items().entries()) {
    const bed = m.posOf(c.parts.find((p) => p.kind === 'wood' && p.x === c.parts[0].x + 1 + (k % 3) && p.y === c.parts[0].y && p.z === c.parts[0].z + 1 + Math.floor(k / 3))!);
    b.load(id, v3(bed.x, bed.y + 0.55, bed.z));
  }
  b.run(1);
  b.steer(c, [[-60, 40.7], [-36, 40.7], [-20, 40.7]], { top: 5, near: 0.8 });
  const left = b.g.world.constructs.get(con.id)?.parts.length ?? 0;
  if (holds) expect(left).toBe(n);
  else expect(left).toBeLessThan(n);
}, 30000);

test.each([
  { wide: 3, long: 13, most: 1 },
  { wide: 7, long: 13, most: 5 },
  { wide: 8, long: 13, most: 1 },
  { wide: 8, long: 22, most: 12 },
])('piers put where the game points make a bridge $wide wide and $long long hold', ({ wide, long, most }) => {
  const parts: Part[] = [];
  const put = (kind: 'wood' | 'foundation', x: number, y: number, z: number): number => parts.push({ id: parts.length + 1, kind, x, y, z, dir: 2, yaw: 0, g: 0, paint: 0, cfg: 0 });
  for (let x = 0; x <= long + 1; x++) for (let z = 0; z < wide; z++) put(x === 0 || x === long + 1 ? 'foundation' : 'wood', x, 0, z);
  let n = 0;
  for (let at = weakSpot(parts, bridgeDeck(parts, 0)!); at; at = weakSpot(parts, bridgeDeck(parts, 0)!)) {
    put('foundation', at.x, -1, at.z);
    if (++n > 30) break;
  }
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(most);
});
