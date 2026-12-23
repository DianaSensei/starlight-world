import { cellKey } from './grid';
import type { Part } from './construct';
import type { PartKind } from './parts';

/** Blocks with a full flat top. */
export const FLAT = new Set<PartKind>(['foundation', 'bamboo', 'wood', 'iron', 'brick', 'glass', 'ice']);

export interface Slab {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  /** Any part of it: they all have the same skin. */
  part: Part;
}

/** Joins neighbouring blocks with open tops into rectangles. Goods and wheels crossing single blocks catch on every seam. */
export function slabs(parts: readonly Part[], covered: (p: Part) => boolean, skin: (p: Part) => string): Slab[] {
  const open = new Map<string, Part>();
  for (const p of parts) if (FLAT.has(p.kind) && !covered(p)) open.set(cellKey(p.x, p.y, p.z), p);
  const out: Slab[] = [];
  const sorted = [...open.values()].sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
  for (const p of sorted) {
    if (!open.has(cellKey(p.x, p.y, p.z))) continue;
    const key = skin(p);
    const fits = (x: number, z: number): boolean => {
      const q = open.get(cellKey(x, p.y, z));
      return !!q && skin(q) === key;
    };
    let x1 = p.x;
    while (fits(x1 + 1, p.z)) x1++;
    let z1 = p.z;
    const row = (z: number): boolean => {
      for (let x = p.x; x <= x1; x++) if (!fits(x, z)) return false;
      return true;
    };
    while (row(z1 + 1)) z1++;
    for (let x = p.x; x <= x1; x++) for (let z = p.z; z <= z1; z++) open.delete(cellKey(x, p.y, z));
    if (x1 > p.x || z1 > p.z) out.push({ x0: p.x, x1, z0: p.z, z1, y: p.y, part: p });
  }
  return out;
}
