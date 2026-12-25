import { expect, test } from 'vitest';
import { MAP, MAP_D, MAP_W, PADS, Terrain, v3 } from '@starlight/sim';
import { shrubAt } from './shrubs';

test('taro keeps to low ground, hibiscus and ti plants to the houses, and the meadow stays with plain bushes', () => {
  const t = new Terrain();
  const count = { low: { n: 0, taro: 0 }, home: { n: 0, garden: 0 }, wild: { n: 0, bush: 0, garden: 0, taro: 0 } };
  for (let i = 0; i < MAP_W * MAP_D; i += 7) {
    const [x, z] = [MAP.x0 + (i % MAP_W) + 0.3, MAP.z0 + Math.floor(i / MAP_W) + 0.6];
    const y = t.at(x, z);
    if (y < 1.4) continue;
    const { kind, paint } = shrubAt(v3(x, y, z));
    expect(shrubAt(v3(x, y, z))).toEqual({ kind, paint, size: expect.any(Number) });
    if (kind === 'hibis') expect(paint).toBeGreaterThan(0);
    const near = Math.min(...PADS.map((p) => Math.hypot(p.x - x, p.z - z) - p.r));
    const garden = kind === 'hibis' || kind === 'ti' ? 1 : 0;
    const taro = kind === 'taro' ? 1 : 0;
    if (y < 2) (count.low.n++, (count.low.taro += taro));
    if (near < 6) (count.home.n++, (count.home.garden += garden));
    if (y > 3.2 && near > 25) (count.wild.n++, (count.wild.garden += garden), (count.wild.taro += taro), (count.wild.bush += kind === 'bush' ? 1 : 0));
  }
  const { low, home, wild } = count;
  expect(low.taro / low.n).toBeGreaterThan(2.5 * (wild.taro / wild.n));
  expect(home.garden / home.n).toBeGreaterThan(2.5 * (wild.garden / wild.n));
  expect(wild.bush / wild.n).toBeGreaterThan(0.6);
  if (process.env.SHOW) console.log(low.taro / low.n, home.garden / home.n, wild.bush / wild.n, wild.garden / wild.n, wild.taro / wild.n);
});
