import { expect, test, vi } from 'vitest';

vi.stubGlobal('matchMedia', () => ({ matches: false }));
const { SPEEDS } = await import('./settings');

test('the usual speed is in the middle, and a step on the slider is the same share everywhere', () => {
  expect(SPEEDS.at(1)).toBe(0);
  expect(SPEEDS.of(SPEEDS.lo)).toBeCloseTo(0.2);
  expect(SPEEDS.of(SPEEDS.hi)).toBeCloseTo(5);
  for (const v of [0.2, 0.55, 1, 1.6, 5]) {
    expect(SPEEDS.of(SPEEDS.at(v))).toBeCloseTo(v);
    // Fine enough for any hand.
    expect(SPEEDS.of(SPEEDS.at(v) + SPEEDS.step) / v).toBeCloseTo(1.02, 2);
  }
});
