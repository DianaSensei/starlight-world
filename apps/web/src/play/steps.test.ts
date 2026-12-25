import type { Mirror } from '@starlight/net';
import { CELL, CellMap, qAxis, rotate, Terrain, type Part } from '@starlight/sim';
import { expect, test } from 'vitest';
import { groundAt, partUnder, StepSound, type Ground } from './steps';

const t = new Terrain();
const on = (x: number, z: number, cover = 0, lift = 0) => groundAt(t, { x, y: t.at(x, z) + 0.56 + lift, z }, cover);

test('feet know what they walk on', () => {
  expect(on(14, 38)).toBe('stone');
  expect(on(14, 38, 0.9)).toBe('stone');
  expect(on(-45, 20)).toBe('grass');
  expect(on(-45, 20, 0.9)).toBe('snow');
  expect(on(-90, -72)).toBe('snow');
  expect(on(128, 60)).toBe('sand');
  expect(on(-92, -114)).toBe('ice');
  // The walk of boards in the fishing village, and the sand beside it.
  expect(on(117, 72.3)).toBe('wood');
  expect(on(117, 74.4)).toBe('sand');
  // Whoever stands above the ground stands on boards.
  expect(on(-45, 20, 0, 1)).toBe('wood');
  expect(on(14, 35.8, 0, 0.5)).toBe('stone');
});

test('a floor somebody has built sounds like what it is made of, also when it is turned', () => {
  const [q, p] = [qAxis({ x: 0, y: 1, z: 0 }, 0.7), { x: -45, y: 3.6, z: 20 }];
  const parts = (['wood', 'iron', 'brick', 'ice', 'bamboo'] as const).map((kind, x) => ({ id: x + 1, kind, x, y: 0, z: 2, dir: 0, yaw: 0, g: 0 }) as unknown as Part);
  const m = { cons: new Map([[1, { cells: new CellMap(parts), bodies: new Map([[0, { p, q }]]) }]]) } as unknown as Mirror;
  const heard = parts.map((a) => {
    const c = rotate(q, { x: a.x * CELL, y: 0, z: a.z * CELL });
    // The soles are on top of the block.
    const at = { x: p.x + c.x, y: p.y + CELL / 2 + 0.56, z: p.z + c.z };
    return groundAt(t, at, 0, partUnder(m, at));
  });
  expect(heard).toEqual(['wood', 'iron', 'stone', 'ice', 'wood']);
  expect(partUnder(m, { x: p.x, y: p.y + 3, z: p.z })).toBeUndefined();
});

test('steps of others fade with the distance and are silent far away', () => {
  const heard = (d: number, own = false, ground: Ground = 'grass') => {
    let loud = 0;
    const voice = { from: (_: number, f: () => void) => f(), tone: (_f: number, _l: number, v: number) => void (loud += v), hiss: (_f: number, _l: number, v: number) => void (loud += v) };
    new StepSound(voice as never).step({ at: { x: d, y: 0, z: 0 }, speed: 5, own }, ground, 0, { x: 0, y: 0, z: 0 }, { x: 1, z: 0 });
    return loud;
  };
  expect(heard(0, true)).toBeGreaterThan(0);
  expect(heard(2)).toBeGreaterThan(heard(9));
  expect(heard(9)).toBeGreaterThan(0);
  expect(heard(16)).toBe(0);
});
