import { describe, expect, it } from 'vitest';
import { duskWarmth, shaftStrength } from './shafts';

describe('sunbeams', () => {
  it('are strongest and warmest at dusk, faint at noon and at night', () => {
    expect(shaftStrength(0.5, 0)).toBeGreaterThan(shaftStrength(0, 0) * 2);
    expect(shaftStrength(0.5, 0)).toBeGreaterThan(shaftStrength(1, 0) * 2);
    expect(duskWarmth(0.5)).toBe(1);
    expect(duskWarmth(0)).toBe(0);
    expect(duskWarmth(1)).toBe(0);
  });
  it('fade in rain and stay in range for odd inputs', () => {
    expect(shaftStrength(0.5, 1)).toBeLessThan(shaftStrength(0.5, 0));
    for (const n of [-1, 0, 0.3, 2]) for (const r of [-1, 0, 3]) {
      const k = shaftStrength(n, r);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThan(1.3);
    }
  });
});
