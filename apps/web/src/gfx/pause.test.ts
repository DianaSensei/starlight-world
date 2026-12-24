import { expect, test } from 'vitest';
import { inPieces, paused } from './pause';

const busy = (ms: number): void => {
  const t = performance.now();
  while (performance.now() - t < ms);
};

test('work is broken off once it has gone on for too long, and still gets done', async () => {
  function* work(): Generator<undefined, number> {
    for (let i = 0; i < 6; i++) {
      busy(3);
      yield;
    }
    return 6;
  }
  let others = 0;
  const beat = setInterval(() => others++, 1);
  expect(await inPieces(work(), paused(4))).toBe(6);
  clearInterval(beat);
  expect(others).toBeGreaterThan(1);
});

test('short work is not kept waiting', () => {
  const pause = paused(50);
  expect(pause()).toBeUndefined();
  expect(pause()).toBeUndefined();
});
