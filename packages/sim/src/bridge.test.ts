import { expect, test } from 'vitest';
import { Bot } from './bots';
import { hasFoundation, type Part } from './construct';
import { v3 } from './math';
import { bridgeDeck, cartOver, frameOf, lying, spare, WALKER, weakSpot } from './structure';

const across = [77, 78, 79, 80, 81, 82, 83, 84];

/** Columns of foundations at both ends and under the deck. */
interface Bridge {
  name: string;
  kind?: 'wood' | 'bamboo';
  feet?: number[];
  piers: number[][];
  holds: boolean;
}

// The forecast shown while building has to agree with a real cart: 1 is where joints begin to break.
test.concurrent.each<Bridge>([
  // Of wood it would only just hold or only just not: the ground under both ends does that much.
  { name: 'no pier, of bamboo', kind: 'bamboo', piers: [], holds: false },
  { name: 'one pier in the middle', piers: [[-61, 80]], holds: true },
  // The forecast is for a cart that takes its time. At full speed this one just holds.
  { name: 'a wall of piers off the middle', piers: across.map((z) => [-57, z]), holds: false },
  { name: 'two rows of three', piers: [-64, -58].flatMap((x) => [78, 80, 83].map((z) => [x, z])), holds: true },
  // As somebody leaves it who has pulled the bridge of the order before wider: the banks carry its ends.
  { name: 'a single foot at each end and one pier', feet: [77], piers: [[-61, 80]], holds: true },
])('a loaded cart on a bridge with $name', async ({ kind = 'wood', feet = across, piers, holds }) => {
  const b = await Bot.at('cart');
  b.go(-34, 3.8, 41);
  b.g.sandbox = true;
  const row = (kind: 'wood' | 'bamboo' | 'foundation', y: number, x0: number, z0: number, x1: number, z1: number): void => b.cmd({ c: 'row', kind, con: 0, x: x0, y, z: z0, dir: 2, yaw: 0, paint: 0, to: { x: x1, y, z: z1 } });
  for (const x of [-68, -54]) row('foundation', 5, x, Math.min(...feet), x, Math.max(...feet));
  row(kind, 5, -67, 77, -61, 84);
  row(kind, 5, -60, 77, -55, 84);
  for (const [x, z] of piers) row('foundation', 4, x, z, x, z);
  b.g.sandbox = false;
  const con = [...b.g.world.constructs.values()].find(hasFoundation)!;
  const deck = con.parts.filter((p) => p.kind !== 'foundation');
  const n = con.parts.length;
  expect(n).toBe(104 + feet.length * 2 + piers.length);
  const built = b.g.world.machines.get(con.id)!;
  const stands = lying(con.parts, (p) => built.posOf(p), (x, y, z) => b.g.world.terrain.ground(x, y, z));
  const f = frameOf(con.parts, stands);
  expect(cartOver(f, deck) < 1).toBe(holds);
  expect(weakSpot(con.parts, deck, { stands }) === null).toBe(holds);
  if (holds) expect(spare(f, deck).kg).toBeGreaterThan(WALKER);
  // Three metres are too narrow for its wheels.
  const side = Math.min(...deck.map((p) => p.z));
  expect(cartOver(f, deck.filter((p) => p.z < side + 6))).toBe(Infinity);

  const c = b.stamp('cart', -73, 3, 36, 0);
  b.sit(c);
  const m = b.g.world.machines.get(c.id)!;
  for (const [k, id] of b.items().entries()) {
    const bed = m.posOf(c.parts.find((p) => p.kind === 'wood' && p.x === c.parts[0].x + 1 + (k % 3) && p.y === c.parts[0].y && p.z === c.parts[0].z + 1 + Math.floor(k / 3))!);
    b.load(id, v3(bed.x, bed.y + 0.55, bed.z));
  }
  b.run(1);
  // Not in a hurry: at full speed it is off a joint before that gives in.
  b.steer(c, [[-60, 40.7], [-36, 40.7], [-20, 40.7]], { top: 2.5, near: 0.8 });
  const left = b.g.world.constructs.get(con.id)?.parts.length ?? 0;
  if (holds) expect(left).toBe(n);
  else expect(left).toBeLessThan(n);
}, 30000);

test.each([
  { wide: 3, long: 13, most: 1 },
  { wide: 7, long: 13, most: 1 },
  { wide: 8, long: 13, most: 2 },
  { wide: 8, long: 22, most: 9 },
  // The banks carry both ends. The place that spares most joints a little is the wrong one here: the game asked for pier after pier.
  { wide: 9, long: 12, most: 2, banks: true },
  { wide: 10, long: 12, most: 2, banks: true },
])('piers put where the game points make a bridge $wide wide and $long long hold', ({ wide, long, most, banks }) => {
  const parts: Part[] = [];
  const put = (kind: 'wood' | 'foundation', x: number, y: number, z: number): number => parts.push({ id: parts.length + 1, kind, x, y, z, dir: 2, yaw: 0, g: 0, paint: 0, cfg: 0 });
  for (let x = 0; x <= long + 1; x++) for (let z = 0; z < wide; z++) put(x === 0 || x === long + 1 ? 'foundation' : 'wood', x, 0, z);
  const stands = banks && new Set(parts.filter((p) => p.x === 0 || p.x === long + 1).map((p) => p.id));
  const how = stands ? { stands } : {};
  let n = 0;
  for (let at = weakSpot(parts, bridgeDeck(parts, 0)!, how); at; at = weakSpot(parts, bridgeDeck(parts, 0)!, how)) {
    put('foundation', at.x, -1, at.z);
    if (++n > 30) break;
  }
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(most);
});

test('whatever is dragged over the canal from one foot to another, one pier where the game points makes it bear a bean with a crate', () => {
  const part = (id: number, kind: 'wood' | 'foundation', x: number, y: number, z: number): Part => ({ id, kind, x, y, z, dir: 2, yaw: 0, g: 0, paint: 0, cfg: 0 });
  const left: string[] = [];
  let seen = 0;
  for (const wide of [2, 3, 4]) for (const long of [12, 13]) for (const near of new Set([0, wide >> 1, wide - 1])) for (const far of [0, wide - 1]) for (const lengthwise of [true, false]) {
    const cells = Array.from({ length: wide * long }, (_, i): [number, number] => (lengthwise ? [1 + (i % long), Math.floor(i / long)] : [1 + Math.floor(i / wide), i % wide]));
    const parts = [part(1, 'foundation', 0, 0, near), part(2, 'foundation', long, 0, far)];
    for (const [x, z] of cells) if (x !== long || z !== far) parts.push(part(parts.length + 1, 'wood', x, 0, z));
    const at = weakSpot(parts, bridgeDeck(parts, 0)!, { over: 'bean' });
    const firm = at ? [...parts, part(999, 'foundation', at.x, -1, at.z)] : parts;
    if (!at || weakSpot(firm, bridgeDeck(firm, 0)!, { over: 'bean' }) || spare(frameOf(firm), bridgeDeck(firm, 0)!).kg < WALKER) left.push(`${wide} wide, ${long} long, feet at ${near} and ${far}${lengthwise ? ', lengthwise' : ''}`);
    seen++;
  }
  expect(seen).toBeGreaterThan(50);
  expect(left).toEqual([]);
});
