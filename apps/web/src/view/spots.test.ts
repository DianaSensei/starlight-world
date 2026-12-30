import { readFileSync } from 'node:fs';
import path from 'node:path';
import { BUILDINGS, DEPOTS, qYaw, rotate, Terrain, v3, type Vec } from '@starlight/sim';
import { beforeAll, expect, test } from 'vitest';
import type { Model } from '../gfx/kit';
import { taken } from '../gfx/land';
import { readKit } from '../gfx/pack';
import { SPOTS } from './spots';

const t = new Terrain();
let models: Map<string, Model>;
beforeAll(async () => {
  const f = readFileSync(path.resolve(__dirname, '../../public/dress.bin'));
  models = await readKit(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer);
});
/** Every corner of a model where it lies in the world. */
function corners(s: (typeof SPOTS)[number]): Vec[] {
  const { pos } = models.get(s.name)!;
  return Array.from({ length: pos.length / 3 }, (_, i) => {
    const p = rotate(qYaw(s.yaw), v3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]));
    return v3(p.x + s.at.x, p.y + s.at.y, p.z + s.at.z);
  });
}

test('what lies where the great orders lead to is not in the way: flat, or up against a wall', () => {
  for (const s of SPOTS) {
    const all = corners(s);
    // It touches the ground and does not hang above it.
    expect(Math.min(...all.map((p) => p.y - t.at(p.x, p.z))), s.name).toBeLessThan(0.02);
    for (const p of all) {
      const above = p.y - t.at(p.x, p.z);
      const wall = [0, 1, 2, 3, 4, 5, 6, 7].some((k) => t.at(p.x + Math.sin(k * 0.785) * 1.4, p.z + Math.cos(k * 0.785) * 1.4) > p.y);
      if (above > 0.35) expect(wall, `${s.name}: ${above.toFixed(2)} m high at ${p.x.toFixed(1)} ${p.z.toFixed(1)}`).toBe(true);
      // Nor does a thing with a name on it stick in the rock.
      expect(above, `${s.name} in the ground at ${p.x.toFixed(1)} ${p.z.toFixed(1)}`).toBeGreaterThan(-0.75);
    }
  }
});

test('nothing grows through the boards of the yard, and no house stands on it', () => {
  const yard = corners(SPOTS.find((s) => s.name === 'd_storeyard')!);
  const { x, z } = DEPOTS.home;
  const wide = (of: (p: Vec) => number, mid: number): number => Math.max(...yard.map((p) => Math.abs(of(p) - mid)));
  const [w, d] = [wide((p) => p.x, x), wide((p) => p.z, z)];
  for (let i = -10; i <= 10; i++) for (let k = -10; k <= 10; k++) expect(taken(x + (i / 10) * (w - 0.1), z + (k / 10) * (d - 0.1))).toBe(true);
  for (const b of BUILDINGS) if (b.half) expect(Math.abs(b.x - x) > w - 0.2 || Math.abs(b.z - z) > d - 0.2, b.kind).toBe(true);
});
