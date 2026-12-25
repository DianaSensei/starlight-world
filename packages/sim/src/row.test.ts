import RAPIER from '@dimforge/rapier3d-compat';
import { expect, test } from 'vitest';
import type { Command } from './command';
import { Game } from './game';
import { CELL } from './grid';
import type { PartKind } from './parts';
import { layCells, ROW_MAX, rowCells, type Cell } from './row';
import { makeWorld } from './testkit';

const cell = (v: number): number => Math.floor(v / CELL + 1e-6);
async function game(x = -72, z = 40): Promise<Game> {
  await makeWorld();
  const g = new Game(RAPIER);
  g.world.addPlayer(1, 'Đậu', 1).body.setTranslation({ x, y: 4, z }, true);
  g.bag.wood = 200;
  g.bag.stone = 90;
  for (let i = 0; i < 30; i++) g.tick();
  return g;
}
const send = (g: Game, c: Command): string[] => {
  g.notes = [];
  g.command(1, c);
  return g.notes.filter((n) => n.kind === 'bad').map((n) => n.text);
};
const row = (kind: PartKind, a: Cell, to: Cell, more: Partial<Extract<Command, { c: 'row' }>> = {}): Command => ({ c: 'row', kind, con: 0, ...a, dir: 2, yaw: 0, paint: 0, to, ...more });
const all = (g: Game) => [...g.world.constructs.values()].flatMap((c) => c.parts);

test('cells spread from the first corner, and too many are refused', () => {
  const c = rowCells({ x: 0, y: 0, z: 0 }, { x: -2, y: 0, z: 1 });
  expect(c).toHaveLength(6);
  expect(c[0]).toEqual({ x: 0, y: 0, z: 0 });
  expect(c.at(-1)).toEqual({ x: -2, y: 0, z: 1 });
  // As wide as a cart needs it, and over both edges of the canal.
  expect(rowCells({ x: 0, y: 0, z: 0 }, { x: 13, y: 0, z: -7 })).toHaveLength(ROW_MAX);
  expect(rowCells({ x: 0, y: 0, z: 0 }, { x: 13, y: 0, z: 8 })).toEqual([]);
  expect(rowCells({ x: 0, y: 0, z: 0 }, { x: 1e9, y: 0, z: 0 })).toEqual([]);
  // A cell in the way is walked around; behind a full barrier nothing is laid.
  const wall = layCells(rowCells({ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }), () => false, (p) => (p.x === 2 ? 'no' : undefined));
  expect(wall.laid.map((p) => p.x)).toEqual([0, 1]);
  expect(wall.stopped).toHaveLength(3);
});

test('one pull crosses the canal and joins both banks', async () => {
  const g = await game(-34.6, 40);
  const z = cell(40);
  const near = cell(-33.8);
  const far = cell(-26.2);
  const had = g.bag.wood!;
  expect(send(g, { c: 'place', kind: 'foundation', con: 0, x: near, y: 5, z, dir: 2, yaw: 0, paint: 0 })).toEqual([]);
  expect(send(g, { c: 'place', kind: 'foundation', con: 0, x: far, y: 5, z, dir: 2, yaw: 0, paint: 0 })).toEqual([]);
  expect(g.world.constructs.size).toBe(2);
  expect(send(g, row('wood', { x: near + 1, y: 5, z }, { x: far - 1, y: 5, z }))).toEqual([]);
  expect(g.world.constructs.size).toBe(1);
  expect(all(g)).toHaveLength(far - near + 1);
  expect(had - g.bag.wood!).toBe(far - near - 1);
  // It carries a bean with a crate.
  const id = [...g.world.constructs.keys()][0];
  for (let i = 0; i < 60; i++) g.tick();
  expect(Math.max(...g.world.stress.get(id)!.ratio.values())).toBeLessThan(1);
  // One undo takes back the whole pull, and pays it back.
  expect(send(g, { c: 'undo' })).toEqual([]);
  expect(all(g).map((p) => p.kind)).toEqual(['foundation', 'foundation']);
  expect(g.bag.wood).toBe(had);
}, 20000);

test('a floor grows around what stands there, and stops at the last plank paid for', async () => {
  const g = await game();
  const a = { x: cell(-74), y: 6, z: cell(43) };
  expect(send(g, { c: 'place', kind: 'foundation', con: 0, ...a, dir: 2, yaw: 0, paint: 0 })).toEqual([]);
  const id = [...g.world.constructs.keys()][0];
  const base = all(g)[0];
  // Counted in the cells of the building itself.
  expect(send(g, row('wood', { x: base.x + 1, y: base.y, z: base.z }, { x: base.x + 4, y: base.y, z: base.z + 3 }, { con: id, on: base.id }))).toEqual([]);
  expect(all(g)).toHaveLength(17);
  g.bag.wood = 3;
  const bad = send(g, row('wood', { x: base.x + 1, y: base.y + 1, z: base.z }, { x: base.x + 4, y: base.y + 3, z: base.z }, { con: id, on: all(g).find((p) => p.x === base.x + 1 && p.z === base.z)!.id }));
  expect(bad[0]).toBe('Đặt được 3/12. Hết gỗ.');
  expect(g.bag.wood ?? 0).toBe(0);
}, 20000);

test('wheels go on in a row along a frame', async () => {
  const g = await game();
  g.sandbox = true;
  const a = { x: cell(-74), y: 8, z: cell(43) };
  expect(send(g, row('wood', a, { ...a, x: a.x + 5 }))).toEqual([]);
  const [id, con] = [...g.world.constructs][0];
  const first = con.parts[0];
  expect(send(g, row('wheel', { x: first.x, y: first.y, z: first.z + 1 }, { x: first.x + 5, y: first.y, z: first.z + 1 }, { con: id, on: first.id, dir: 4 }))).toEqual([]);
  const wheels = con.parts.filter((p) => p.kind === 'wheel');
  expect(wheels).toHaveLength(6);
  expect(new Set(wheels.map((p) => p.g)).size).toBe(6);
}, 20000);

test('a full pull on a large building stays quick', async () => {
  const g = await game();
  g.sandbox = true;
  const a = { x: cell(-76), y: 6, z: cell(41) };
  send(g, { c: 'place', kind: 'foundation', con: 0, ...a, dir: 2, yaw: 0, paint: 0 });
  for (let k = 1; k <= 4; k++) send(g, row('wood', { ...a, y: a.y + k }, { x: a.x + 7, y: a.y + k, z: a.z + 13 }));
  expect(all(g).length).toBe(1 + 4 * ROW_MAX);
  // About 20 ms on a laptop: the building is put together once, not once for each part.
  const t = performance.now();
  send(g, row('wood', { ...a, y: a.y + 5 }, { x: a.x + 7, y: a.y + 5, z: a.z + 13 }));
  expect(performance.now() - t).toBeLessThan(400);
}, 20000);
