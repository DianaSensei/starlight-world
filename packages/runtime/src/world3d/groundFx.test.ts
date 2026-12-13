import { describe, expect, it } from 'vitest';
import { GroundShapes } from './groundFx';

const shapes = () => new GroundShapes((x, y) => x + y);

describe('ground shapes', () => {
  it('lays a disc just above the ground at each corner', () => {
    const g = shapes();
    g.disc(2, 3, 1, [255, 0, 0], 0.5);
    expect(g.count % 3).toBe(0);
    for (let i = 0; i < g.count; i++) {
      const [x, y, z] = [g.positions[i * 3], g.positions[i * 3 + 1], g.positions[i * 3 + 2]];
      expect(Math.hypot(x - 2, z - 3)).toBeLessThanOrEqual(1.0001);
      expect(y).toBeCloseTo(x + z + 0.05, 4);
    }
  });

  it('draws nothing when clear, invisible or empty, and never overflows', () => {
    const g = shapes();
    g.disc(0, 0, 1, [1, 1, 1], 0);
    g.line(1, 1, 1, 1, 0.1, [1, 1, 1], 1);
    g.disc(0, 0, 0, [1, 1, 1], 1);
    expect(g.count).toBe(0);
    for (let i = 0; i < 2000; i++) g.ring(0, 0, 4, 5, [1, 1, 1], 1);
    expect(g.count).toBeLessThanOrEqual(g.positions.length / 3);
    g.clear();
    expect(g.count).toBe(0);
  });
});
