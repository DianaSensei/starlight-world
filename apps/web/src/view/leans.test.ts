import { expect, test } from 'vitest';
import { resourceNodes, rotate, Terrain } from '@starlight/sim';
import { leanOf } from './world';

test('stones and ores lie on their slope, whatever grows stands upright', () => {
  const t = new Terrain();
  let steep = 0;
  for (const n of resourceNodes(t)) {
    const up = rotate(leanOf(t, n), { x: 0, y: 1, z: 0 });
    if (!/ore|stone|sulfur/.test(n.mat)) {
      expect(up.y).toBe(1);
      continue;
    }
    expect(Math.hypot(up.x, up.y, up.z)).toBeCloseTo(1, 6);
    const [gx, gz] = [(t.at(n.x + 0.6, n.z) - t.at(n.x - 0.6, n.z)) / 1.2, (t.at(n.x, n.z + 0.6) - t.at(n.x, n.z - 0.6)) / 1.2];
    // It leans downhill, and never more than the ground does.
    expect(up.x * gx + up.z * gz).toBeLessThan(1e-9);
    expect(Math.hypot(up.x, up.z) / up.y).toBeCloseTo(Math.hypot(gx, gz) * 0.8, 5);
    if (Math.hypot(gx, gz) > 0.3) steep++;
  }
  expect(steep).toBeGreaterThan(3);
});
