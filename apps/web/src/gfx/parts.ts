import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { POND } from '@starlight/sim';

/**
 * What only some of the ground has. A square of it without one of these is drawn by a shader without it: a card runs a long one more slowly even
 * past the parts it skips. All of them are places of the ground shader, as wide as they can get there.
 */
const ROUND = { LCOLD: [-104, -96, 66], LHOT: [130, -74, 64], LDRY: [128, 72, 46], LMARKET: [14, 38, 26], LYARD: [-72, 40, 21], LHILL: [24, -62, 14], LFAIR: [-6, 11.4, 14.8], LPOND: [POND.x, POND.z, 14] } as const;
/** The two roads: from and to, x and z. */
const ROADS = [
  [17, -62, 27, 16],
  [-54, 37, -8, 43],
] as const;
export const PARTS = [...(Object.keys(ROUND) as (keyof typeof ROUND)[]), 'LROAD', 'LMEADOW', 'LSHORE'] as const;
export type Part = (typeof PARTS)[number];
/** Grass grows from here up, and the sea reaches no higher than that, metres. A square with fewer triangles leaves the true ground by less than the difference to the shader. */
const MEADOW = 0.2;
const SHORE = 0.9;

/** Every kind of square is one more shader to build while the player waits, a tenth of a second each: there are few, and a square may have a little too much. */
const KINDS: readonly (readonly Part[])[] = [
  ['LSHORE'],
  ['LSHORE', 'LMEADOW', 'LCOLD', 'LPOND'],
  ['LSHORE', 'LMEADOW', 'LHOT'],
  ['LSHORE', 'LMEADOW', 'LDRY'],
  ['LSHORE', 'LMEADOW', 'LROAD', 'LYARD'],
  ['LSHORE', 'LMEADOW', 'LROAD', 'LMARKET', 'LFAIR', 'LHILL'],
  PARTS,
];
/** The shader for ground made of these triangles. */
export const partsFor = (g: Parameters<typeof partsOf>[0]): readonly Part[] => {
  const has = [...partsOf(g)];
  return KINDS.find((k) => has.every((p) => k.includes(p)))!;
};
/** What there is on it. */
export function partsOf(g: { pos: Float32Array; idx: Uint32Array }): Set<Part> {
  const has = new Set<Part>();
  for (let i = 0; i < g.idx.length; i += 3) {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) {
      const a = g.idx[i + k] * 3;
      const [x, y, z] = [g.pos[a], g.pos[a + 1], g.pos[a + 2]];
      [x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)];
      if (y > MEADOW) has.add('LMEADOW');
      if (y < SHORE) has.add('LSHORE');
    }
    for (const [name, [x, z, r]] of Object.entries(ROUND)) if (Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < r) has.add(name as Part);
    for (const [a, b, c, d] of ROADS) if (x1 > a && x0 < c && z1 > b && z0 < d) has.add('LROAD');
  }
  return has;
}
const parts = new WeakMap<AbstractMesh, readonly Part[]>();
/** To be told before a square is drawn for the first time. Without it the shader has everything. */
export const tellParts = (m: AbstractMesh, has: readonly Part[]): void => void parts.set(m, has);
export const partsTold = (m?: AbstractMesh): readonly Part[] | undefined => m && parts.get(m);
