import { expect, test } from 'vitest';
import { MAP, MAP_D, MAP_W, Terrain } from '@starlight/sim';
import { landTiles } from './land';

test('the squares of the ground cover the map once and meet without a gap or an edge in the light', () => {
  const t = new Terrain();
  const squares = landTiles(t);
  squares.pop();
  let cells = 0;
  const seen = new Map<number, string>();
  for (const { pos, nor, idx } of squares) {
    cells += idx.length / 6;
    expect(Math.max(...idx)).toBeLessThan(pos.length / 3);
    for (let k = 0; k < pos.length; k += 3) {
      const [i, j] = [pos[k] - MAP.x0, pos[k + 2] - MAP.z0];
      if (Math.abs(pos[k + 1] - t.heights[j * t.w + i]) > 1e-4) throw new Error(`the ground at ${i},${j} is not where one stands`);
      const at = j * t.w + i;
      const here = `${pos[k + 1]} ${nor[k]} ${nor[k + 1]} ${nor[k + 2]}`;
      if ((seen.get(at) ?? here) !== here) throw new Error(`two squares differ at ${i},${j}`);
      seen.set(at, here);
    }
  }
  expect(cells).toBe(MAP_W * MAP_D);
  expect(seen.size).toBe(t.w * t.d);
});
