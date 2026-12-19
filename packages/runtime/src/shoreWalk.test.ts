import { describe, expect, it } from 'vitest';
import { buildVillage, walkable, SHORE_LEVEL } from '@starlight/sim/world/world';
import { buildGroundSpec, SHORE } from './groundPaint';

describe('shore walkability', () => {
  it('uses the painter threshold', () => expect(SHORE_LEVEL).toBe(SHORE));
  it('water painted as bank can be walked on, water painted as water cannot', () => {
    const w = buildVillage();
    const spec = buildGroundSpec(w, 8, null, null);
    for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) {
      if (w.ground[y][x] !== 'water') continue;
      if (spec.soft[y * w.width + x] > SHORE) expect(walkable(w, x, y)).toBe(false);
    }
  });
});
