import { describe, expect, it } from 'vitest';
import { DECOR } from './decorData';
import { PARCELS } from './world';

describe('set dressing', () => {
  it('never stands on a land parcel (a pumpkin in the middle of the crops)', () => {
    for (const [pack, name, x, y] of DECOR) {
      for (const p of PARCELS) {
        const inside = x > p.x0 - 0.5 && x < p.x0 + p.w - 0.5 && y > p.y0 - 0.5 && y < p.y0 + p.h - 0.5;
        expect(inside, `${pack}/${name} at ${x},${y} is on parcel ${p.id}`).toBe(false);
      }
    }
  });
});
