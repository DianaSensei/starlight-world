import { describe, expect, it } from 'vitest';
import { liteMode, scale3d, setLiteMode } from './quality';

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

describe('lite mode', () => {
  it('is off by default and the lite scale is 1', () => {
    setLiteMode(false);
    expect(liteMode()).toBe(false);
    expect(scale3d(1100, 700, 2, true)).toBe(1);
    expect(scale3d(1100, 700, 2)).toBe(2);
  });
  it('lowers the scale to 1 when switched on', () => {
    setLiteMode(true);
    expect(scale3d(1100, 700, 2)).toBe(1);
    setLiteMode(false);
  });
});
