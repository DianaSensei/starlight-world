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
  ['LSHORE', 'LMEADOW', 'LYARD'],
  ['LSHORE', 'LMEADOW', 'LMARKET'],
  ['LSHORE', 'LMEADOW', 'LROAD', 'LYARD', 'LHILL'],
  ['LSHORE', 'LMEADOW', 'LROAD', 'LMARKET', 'LFAIR'],
  PARTS,
];
/** The shader for ground made of these triangles. */
export function partsFor(g: Parameters<typeof partsOf>[0]): readonly Part[] {
  const has = [...partsOf(g)];
  return KINDS.find((k) => has.every((p) => k.includes(p)))!;
}
/** What there is on it. */
export function partsOf({ pos, idx }: { pos: ArrayLike<number>; idx: ArrayLike<number> }): Set<Part> {
  const has = new Set<Part>();
  let [x0, x1, y0, y1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  const near = (x: number, z: number, r: number): boolean => Math.max(x0 - x, 0, x - x1) ** 2 + Math.max(z0 - z, 0, z - z1) ** 2 < r * r;
  /** Takes the box around some corners. */
  const box = (n: number, corner: (k: number) => number): void => {
    [x0, x1, y0, y1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (let k = 0; k < n; k++) {
      const a = corner(k) * 3;
      if (pos[a] < x0) x0 = pos[a];
      if (pos[a] > x1) x1 = pos[a];
      if (pos[a + 1] < y0) y0 = pos[a + 1];
      if (pos[a + 1] > y1) y1 = pos[a + 1];
      if (pos[a + 2] < z0) z0 = pos[a + 2];
      if (pos[a + 2] > z1) z1 = pos[a + 2];
    }
  };
  box(pos.length / 3, (k) => k);
  if (y1 > MEADOW) has.add('LMEADOW');
  if (y0 < SHORE) has.add('LSHORE');
  // The bed around the map is a ring of long triangles with nothing in the middle, so what lies in the box of all of them is looked for in each.
  let left: [Part, () => boolean][] = [...Object.entries(ROUND).map(([p, [x, z, r]]): [Part, () => boolean] => [p as Part, () => near(x, z, r)]), ['LROAD', () => ROADS.some((s) => x1 > s[0] && x0 < s[2] && z1 > s[1] && z0 < s[3])]];
  left = left.filter(([, meets]) => meets());
  for (let i = 0; i < idx.length && left.length; i += 3) {
    box(3, (k) => idx[i + k]);
    left = left.filter(([part, meets]) => !meets() || !has.add(part));
  }
  return has;
}
const parts = new WeakMap<AbstractMesh, readonly Part[]>();
/** To be told before a square is drawn for the first time. Without it the shader has everything. */
export const tellParts = (m: AbstractMesh, has: readonly Part[]): void => void parts.set(m, has);
export const partsTold = (m?: AbstractMesh): readonly Part[] | undefined => m && parts.get(m);
