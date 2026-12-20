import { ARENA_RADIUS_TILES, ARENA_TILES, TILE_SIZE } from './constants';
import type { Tile } from './types';

const MID = (ARENA_TILES - 1) / 2;

/** The tiles of a fresh arena: a square grid cut to a rough circle, in row-major order. */
export function buildTiles(): Tile[] {
  const out: Tile[] = [];
  for (let j = 0; j < ARENA_TILES; j++) {
    for (let i = 0; i < ARENA_TILES; i++) {
      if (Math.hypot(i - MID, j - MID) <= ARENA_RADIUS_TILES) out.push({ i, j, state: 'solid', timer: 0, dwell: 0 });
    }
  }
  return out;
}

/** Grid cell to position in the tile list (-1 where the arena has no tile). Fixed: every arena is cut the same way. */
const INDEX: number[] = (() => {
  const idx = new Array<number>(ARENA_TILES * ARENA_TILES).fill(-1);
  buildTiles().forEach((t, k) => {
    idx[t.j * ARENA_TILES + t.i] = k;
  });
  return idx;
})();

/** Number of tiles in an arena. */
export const TILE_COUNT = INDEX.filter((k) => k >= 0).length;

/** Position in the tile list of cell (i, j), or -1 when it is outside the arena. */
export function tileIndex(i: number, j: number): number {
  if (i < 0 || j < 0 || i >= ARENA_TILES || j >= ARENA_TILES) return -1;
  return INDEX[j * ARENA_TILES + i];
}

/** Position in the tile list of the tile under world point (x, z), or -1. */
export function tileIndexAt(x: number, z: number): number {
  return tileIndex(Math.floor(x / TILE_SIZE + ARENA_TILES / 2), Math.floor(z / TILE_SIZE + ARENA_TILES / 2));
}

/** World x of the middle of column i. */
export function tileCenterX(i: number): number {
  return (i - MID) * TILE_SIZE;
}

/** World z of the middle of row j. */
export function tileCenterZ(j: number): number {
  return (j - MID) * TILE_SIZE;
}
