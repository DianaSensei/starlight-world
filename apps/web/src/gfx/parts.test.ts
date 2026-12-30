import { expect, test } from 'vitest';
import { coldness, fireness, inFair, offPond, PADS, roadX, Terrain } from '@starlight/sim';
import { islandShape } from './isle';
import { landTiles } from './land';
import { PARTS, partsFor, type Part } from './parts';

test('a square of the ground has the shader for everything that is on it', () => {
  const t = new Terrain();
  const squares = landTiles(t);
  squares.pop();
  const court = (id: string, r: number) => (x: number, z: number): boolean => PADS.some((p) => p.id === id && Math.hypot(x - p.x, z - p.z) < r);
  const on: Record<Part, (x: number, z: number, y: number) => boolean> = {
    LCOLD: (x, z) => coldness(x, z) > 0,
    LHOT: (x, z) => fireness(x, z) > 0,
    LDRY: (x, z) => Math.hypot(x - 128, z - 72) < 45,
    LMARKET: court('market', 25.8),
    LYARD: court('home', 20.6),
    LHILL: court('hill', 13.8),
    LFAIR: (x, z) => inFair(x, z, 0),
    LPOND: (x, z) => offPond(x, z) < 0.6,
    LROAD: (x, z) => (Math.abs(x - roadX(z)) < 2.35 && z > -62 && z < 16) || (Math.abs(z - 40) < 2.25 && x > -54 && x < -8),
    LMEADOW: (_x, _z, y) => y > 0.4,
    LSHORE: (_x, _z, y) => y < 0.62,
  };
  const kinds = new Set<unknown>();
  for (const g of squares) {
    const has = partsFor(g);
    kinds.add(has);
    for (let k = 0; k < g.pos.length; k += 3) for (const [part, is] of Object.entries(on)) if (is(g.pos[k], g.pos[k + 2], g.pos[k + 1]) && !has.includes(part as Part)) throw new Error(`no ${part} for the square at ${g.pos[k]},${g.pos[k + 2]}`);
  }
  // Where two climates met, a square would need the shader with everything.
  expect(kinds.has(PARTS)).toBe(false);
  expect(kinds.size).toBe(8);
  expect(kinds.has(partsFor(islandShape()))).toBe(true);
});
