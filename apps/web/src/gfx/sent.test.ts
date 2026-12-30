import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Scene } from '@babylonjs/core/scene';
import { qYaw, v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import { Batch, Sent, type Model } from './kit';

test('the card always ends up with the numbers it is meant to show, and is told nothing twice', () => {
  const s = new Sent();
  const a = Float32Array.from({ length: 64 }, (_, i) => i);
  const card = new Float32Array(64);
  let told = 0;
  const send = (n: number): void => {
    if (s.lacks(a, n)) {
      card.set(a.subarray(0, n));
      told++;
    }
    expect([...card.subarray(0, n)]).toEqual([...a.subarray(0, n)]);
  };
  s.all(a);
  card.set(a);
  send(64);
  expect(told).toBe(0);
  a[20] = 7;
  // What lies behind the end of the list does not matter until the list is longer again.
  send(16);
  expect(told).toBe(0);
  send(32);
  send(32);
  expect(told).toBe(1);
  // By chance, over and over: lists of any length, with a change here and there or none.
  let r = 1;
  const roll = (n: number): number => (r = (r * 48271) % 2147483647) % n;
  let same = 0;
  for (let i = 0; i < 3000; i++) {
    if (roll(3) === 0) a[roll(64)] = roll(5);
    const was = told;
    send(1 + roll(64));
    if (told === was) same++;
  }
  expect(same).toBeGreaterThan(1000);
});

test('a list that was made ready before anything was in it takes its first few copies, and more than it had room for', () => {
  const scene = new Scene(new NullEngine());
  const nine = (v: number): Float32Array => new Float32Array(9).fill(v);
  const plank = { name: 'wood', size: 1, reach: 1, pos: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0), nor: nine(0), col: nine(1), surf: new Float32Array(12), idx: Uint16Array.of(0, 1, 2) } as unknown as Model;
  const b = new Batch(scene, plank, new StandardMaterial('m', scene), false);
  b.ready();
  for (const n of [3, 3, 1, 40, 5]) {
    b.begin();
    for (let i = 0; i < n; i++) b.add(v3(i, 0, 0), qYaw(0));
    b.end();
    expect(b.mesh.thinInstanceCount).toBe(n);
    expect(b.mesh.isEnabled()).toBe(true);
  }
  scene.getEngine().dispose();
});
test('a longer list than the one before is told anew, whoever made it', () => {
  const s = new Sent();
  expect(s.lacks(Float32Array.of(1, 2, 3, 4), 2)).toBe(true);
  expect(s.lacks(Float32Array.of(1, 2, 3, 4), 2)).toBe(false);
  expect(s.lacks(Float32Array.of(1, 2, 3, 4, 5, 6), 6)).toBe(true);
  expect(s.lacks(Float32Array.of(1, 2, 3, 4, 5, 6), 6)).toBe(false);
});
