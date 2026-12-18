import { describe, expect, it } from 'vitest';
import { edgeHeight, outsideMap } from './edge';

describe('edge of the map', () => {
  it('is flat on the map and on the near sides, hilly on the far sides', () => {
    expect(edgeHeight(40, 50, 96, 216)).toBe(0);
    expect(edgeHeight(120, 100, 96, 216)).toBe(0); // east: the near side
    expect(edgeHeight(40, 260, 96, 216)).toBe(0); // south: the near side
    let max = 0;
    for (let x = -60; x < 0; x += 3) for (let z = 0; z < 100; z += 3) max = Math.max(max, edgeHeight(x, z, 96, 216));
    expect(max).toBeGreaterThan(3);
    expect(outsideMap(-5, 10, 96, 216)).toBe(5);
  });
});
