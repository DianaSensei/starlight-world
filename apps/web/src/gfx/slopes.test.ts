import { rotate, Terrain, v3 } from '@starlight/sim';
import { expect, it } from 'vitest';
import { slopes } from './slopes';

it('vines lie against the rock all the way down', () => {
  const t = new Terrain();
  let vines = 0;
  const loose: string[] = [];
  slopes(t, 1, () => true, (kind, at, q, size) => {
    if (kind !== 'vine') return;
    vines++;
    for (let k = 0; k <= 8; k++) {
      const o = rotate(q, v3(0, (-1.6 * size * k) / 8, 0));
      const [x, y, z] = [at.x + o.x, at.y + o.y, at.z + o.z];
      // Straight down to the ground is never nearer than square to the slope; what counts is the nearer of down and sideways.
      const drop = y - t.at(x, z);
      let side = 0;
      const [nx, nz] = [t.at(x + 0.3, z) - t.at(x - 0.3, z), t.at(x, z + 0.3) - t.at(x, z - 0.3)];
      const n = Math.hypot(nx, nz) || 1;
      while (side < 2 && t.at(x + (nx / n) * side, z + (nz / n) * side) < y) side += 0.05;
      if (Math.min(drop, side) > 0.35) loose.push(`${at.x.toFixed(1)}, ${at.z.toFixed(1)}: ${Math.min(drop, side).toFixed(2)} m off after ${(1.6 * size * k / 8).toFixed(1)} m`);
    }
  });
  expect(loose).toEqual([]);
  expect(vines).toBeGreaterThan(40);
});
