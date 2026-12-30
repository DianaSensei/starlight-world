import { v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { Batches } from './batches';
import type { Fx } from './fx';
import { popIn, Pops } from './pops';

const paper = { get: () => ({ add: () => undefined }), lay: () => undefined } as unknown as Batches;
const fx = { sparks: () => undefined } as unknown as Fx;
/** Coins fly to somebody who stands still, for `s` seconds. Returns how often a picture went wrong. */
function fly(pops: Pops, s: number): number {
  let wrong = 0;
  for (let i = 0; i < s * 60; i++)
    try {
      pops.step(1 / 60, paper, fx, v3(2, 1, 0));
    } catch {
      wrong++;
    }
  return wrong;
}

test('every coin comes home once', () => {
  const pops = new Pops();
  const home: number[] = [];
  pops.onCoin = (_, no) => home.push(no);
  pops.burst(v3(0, 1, 0), 120);
  expect(fly(pops, 5)).toBe(0);
  expect(home).toHaveLength(10);
  expect(new Set(home).size).toBe(10);
});

test('a sound that fails costs one picture and not all that follow', () => {
  const pops = new Pops();
  let calls = 0;
  pops.onCoin = (_, no) => {
    calls++;
    if (no === 0) throw new RangeError('no such volume');
  };
  pops.burst(v3(0, 1, 0), 120);
  expect(fly(pops, 5)).toBe(1);
  expect(calls).toBeGreaterThan(7);
});

test('a new part springs up to its size and stays there', () => {
  expect(popIn(0)).toBe(0);
  expect(popIn(10)).toBe(1);
});
