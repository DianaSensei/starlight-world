import { DIRS } from './grid';

/** Most parts one pull can lay, a floor over the canal wide enough for a cart, and the most cells it reaches along one axis. */
export const ROW_MAX = 112;
export const ROW_SPAN = 24;

export interface Cell {
  x: number;
  y: number;
  z: number;
}
const id = (c: Cell): string => `${c.x},${c.y},${c.z}`;

/** Cells of the box between two corners, layer by layer and nearest to `a` first: a row, a floor or a wall. Empty when it is too large. */
export function rowCells(a: Cell, b: Cell): Cell[] {
  const d = [b.x - a.x, b.y - a.y, b.z - a.z];
  const n = d.map((v) => Math.abs(v) + 1);
  if (n.some((v) => !(v <= ROW_SPAN)) || n[0] * n[1] * n[2] > ROW_MAX) return [];
  const s = d.map(Math.sign);
  const out: Cell[] = [];
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) out.push({ x: a.x + i * s[0], y: a.y + j * s[1], z: a.z + k * s[2] });
  const far = (c: Cell): number => Math.abs(c.y - a.y) * 99 + Math.abs(c.x - a.x) + Math.abs(c.z - a.z);
  return out.sort((p, q) => far(p) - far(q));
}

/**
 * Lays cells one after another. Cells that are built already are walked over, and a cell nothing leads to is left out.
 * `put` returns why a cell cannot be used. The rules and the preview share this, so they agree on what will stand.
 */
export function layCells(cells: readonly Cell[], built: (c: Cell) => boolean, put: (c: Cell, first: boolean) => string | undefined): { laid: Cell[]; stopped: Cell[]; why?: string } {
  const have = new Set<string>();
  const laid: Cell[] = [];
  const stopped: Cell[] = [];
  let why: string | undefined;
  for (const [i, c] of cells.entries()) {
    if (built(c)) {
      have.add(id(c));
      continue;
    }
    const joined = i === 0 || DIRS.some((v) => have.has(id({ x: c.x + v.x, y: c.y + v.y, z: c.z + v.z })));
    const no = joined ? put(c, i === 0) : 'Không nối tới được';
    if (no) {
      stopped.push(c);
      why ??= no;
    } else {
      laid.push(c);
      have.add(id(c));
    }
  }
  return { laid, stopped, why };
}
