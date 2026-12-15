import { describe, expect, it } from 'vitest';
import { GroundShapes } from './world3d/groundFx';
import { heroRing, hexRgb, playerRing, rallyRing } from './feetRings';

const radii = (g: GroundShapes, cx: number, cy: number) => {
  let min = Infinity;
  let max = 0;
  for (let i = 0; i < g.count; i++) {
    const d = Math.hypot(g.positions[i * 3] - cx, g.positions[i * 3 + 2] - cy);
    min = Math.min(min, d);
    max = Math.max(max, d);
  }
  return { min, max };
};

describe('feet rings', () => {
  it('lie on the ground around the feet, as wide as the screen rings they replace', () => {
    for (const draw of [(g: GroundShapes) => heroRing(g, 5, 7), (g: GroundShapes) => playerRing(g, 5, 7, [61, 111, 181]), (g: GroundShapes) => rallyRing(g, 5, 7, 0.3)]) {
      const g = new GroundShapes(() => 1);
      draw(g);
      expect(g.count).toBeGreaterThan(0);
      const r = radii(g, 5, 7);
      // An open ring (the feet stay clear) about 0.4 tiles out: 17-20 px at zoom 1 in the iso view.
      expect(r.min).toBeGreaterThan(0.3);
      expect(r.max).toBeLessThan(0.47);
      for (let i = 0; i < g.count; i++) expect(g.positions[i * 3 + 1]).toBeCloseTo(1.05, 5);
    }
  });

  it('reads tunic colours', () => {
    expect(hexRgb('#3d6fb5')).toEqual([61, 111, 181]);
    expect(hexRgb('#3d6fb5')).toBe(hexRgb('#3d6fb5'));
    expect(hexRgb('nope')).toEqual([255, 255, 255]);
  });
});
