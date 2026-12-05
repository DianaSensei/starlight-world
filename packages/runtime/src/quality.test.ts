import { describe, expect, it } from 'vitest';
import { scale3d } from './quality';

describe('scale3d', () => {
  it('keeps the screen ratio for a normal window and lowers it for a huge Retina one', () => {
    expect(scale3d(1100, 700, 2)).toBe(2);
    expect(scale3d(1100, 700, 1)).toBe(1);
    const big = scale3d(2000, 1154, 2);
    expect(big).toBeGreaterThan(1.3);
    expect(big).toBeLessThan(1.6);
    expect(2000 * 1154 * big * big).toBeLessThanOrEqual(4_500_000 * 1.01);
  });
  it('never goes below 1', () => {
    expect(scale3d(6000, 4000, 2)).toBe(1);
  });
});
