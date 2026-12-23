import { describe, expect, it } from 'vitest';
import { stick, strokes } from './drum';

describe('the festival drum', () => {
  it('plays every stroke once, however the time is cut into frames', () => {
    const all = strokes(1000, 1060);
    const cut = Array.from({ length: 3600 }, (_, i) => strokes(1000 + i / 60, 1000 + (i + 1) / 60)).flat();
    expect(all.length).toBeGreaterThan(150);
    expect(cut.length).toBe(all.length);
    expect(all.every((h, i) => !i || h.t > all[i - 1].t)).toBe(true);
  });
  it('has the stick on the skin at each stroke, and off it between two', () => {
    for (const h of strokes(500, 520)) {
      expect(stick(h.t + 1e-6, h.hand)).toBeLessThan(0.01);
      expect(stick(h.t - 0.07, h.hand)).toBeGreaterThan(0.5);
    }
  });
});
