import { Terrain } from '@starlight/sim';
import { expect, test } from 'vitest';
import { groundAt, StepSound, type Ground } from './steps';

const t = new Terrain();
const on = (x: number, z: number, cover = 0, lift = 0) => groundAt(t, { x, y: t.at(x, z) + 0.56 + lift, z }, cover);

test('feet know what they walk on', () => {
  expect(on(14, 38)).toBe('stone');
  expect(on(14, 38, 0.9)).toBe('stone');
  expect(on(-45, 20)).toBe('grass');
  expect(on(-45, 20, 0.9)).toBe('snow');
  expect(on(-90, -72)).toBe('snow');
  expect(on(128, 60)).toBe('sand');
  // Whoever stands above the ground stands on boards.
  expect(on(-45, 20, 0, 1)).toBe('wood');
  expect(on(14, 35.8, 0, 0.5)).toBe('stone');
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
