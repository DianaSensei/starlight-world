import { describe, expect, it } from 'vitest';
import { sweep } from './sweep';

/** Open ground with a one-tile wall at x = 11. */
const ok = (x: number, y: number) => Math.round(x) !== 11 || Math.round(y) > 20;

describe('sweep', () => {
  it('a fast shove on a slow frame stops at a one-tile wall instead of landing behind it', () => {
    const p = { x: 10, y: 5 };
    const v = { x: 50, y: 0 };
    sweep(p, v, 0.05, ok);
    expect(p.x).toBeLessThan(10.5);
    expect(v.x).toBe(0);
  });

  it('covers the same ground as one step when nothing is in the way', () => {
    const p = { x: 0, y: 30 };
    const v = { x: 30, y: 40 };
    sweep(p, v, 0.05, ok);
    expect(p.x).toBeCloseTo(1.5);
    expect(p.y).toBeCloseTo(32);
  });

  it('slides along a wall on the free axis', () => {
    const p = { x: 10, y: 5 };
    const v = { x: 20, y: 20 };
    sweep(p, v, 0.05, ok);
    expect(p.x).toBeLessThan(10.5);
    expect(p.y).toBeCloseTo(6);
    expect(v.x).toBe(0);
  });
});
