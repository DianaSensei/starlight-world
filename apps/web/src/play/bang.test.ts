import { v3 } from '@starlight/sim';
import { expect, test } from 'vitest';
import type { Batches } from '../view/batches';
import { Fx } from '../view/fx';
import type { Look } from '../gfx/looks';
import type { Smoke } from '../gfx/smoke';
import { Sound } from './sound';

/** Takes every call and answers with itself; like a browser it refuses a curve that leads to nothing. */
function studio(played: string[]): unknown {
  const node: unknown = new Proxy(() => undefined, {
    get: (_, k) => (k === 'currentTime' ? 0 : k === 'state' ? 'running' : k === 'exponentialRampToValueAtTime' ? (to: number) => {
      if (!(to > 1e-45)) throw new RangeError('The float target value provided (0) should not be in the range (-1.40130e-45, 1.40130e-45).');
      return node;
    } : k === 'start' ? () => void played.push('sound') : node),
    set: () => true,
    apply: () => node,
  });
  return node;
}
const sound = (played: string[]): Sound => Object.assign(Object.create(Sound.prototype) as Sound, { ctx: studio(played), to: studio(played), noise: {}, ear: v3() });

test('a shell too far away to be heard makes no sound, and no error', () => {
  const played: string[] = [];
  const s = sound(played);
  for (const x of [259.9, 260, 281, 900]) s.bang(v3(x, 0, 0));
  expect(played).toEqual([]);
  s.bang(v3(60, 0, 0));
  expect(played.length).toBeGreaterThan(3);
});

test('a shell that bursts is over, whatever comes of its bang', () => {
  const fx = Object.assign(Object.create(Fx.prototype) as object, { shells: [], flashes: [], crowns: [], bits: [], add: () => undefined, sparks: () => undefined, bloom: () => undefined }) as unknown as Fx;
  let bangs = 0;
  fx.shell(v3(), v3(0, 1, 0), 1, () => {
    bangs++;
    throw new Error('no sound');
  }, true);
  const step = (): void => fx.step(1, {} as Batches, {} as Smoke, { mid: [1, 1, 1], glow: 1 } as unknown as Look);
  for (let i = 0; i < 5; i++) {
    try {
      step();
    } catch {
      // The frame that hears of it fails, no other.
    }
  }
  expect(bangs).toBe(1);
});
