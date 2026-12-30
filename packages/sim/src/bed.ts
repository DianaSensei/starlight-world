import { BED_REACH } from './carry';
import type { Part, Pose, Wire } from './construct';
import { CELL, cellKey, DIRS } from './grid';
import { add, dist, rotate, v3, yawOf, type Vec } from './math';
import type { PartKind } from './parts';
import { FLAT } from './slab';

/** Largest goods that fit into one cell, half their width. */
const FITS = 0.25;
/** How far from the place somebody points at goods may end up, metres. */
const STRAY = 1.9;

/** How many cells away from the box somebody points at another one may take the goods. */
const NEXT = 4;
/** What takes goods from a hand: a warm box, or a clamp that grips by itself. The one pointed at, or the nearest free one beside it. */
export function freeHold(c: { parts: readonly Part[]; wires: readonly Wire[] }, aimed: Part, full: (p: Part) => boolean): Part | undefined {
  const takes = (p: Part): boolean => p.kind === 'icebox' || (p.kind === 'clamp' && !c.wires.some((x) => x.b === p.id));
  const far = (p: Part): number => Math.abs(p.x - aimed.x) + Math.abs(p.y - aimed.y) + Math.abs(p.z - aimed.z);
  return c.parts.filter((p) => takes(p) && (p.kind === aimed.kind || !takes(aimed)) && far(p) <= NEXT && !full(p)).sort((a, b) => far(a) - far(b))[0];
}

export interface Slot {
  /** Middle of the goods once they stand there. */
  at: Vec;
  /** Top of what they stand on. */
  foot: Vec;
  /** Direction that lines them up with the vehicle. */
  yaw: number;
}

/** Goods stand on it; rails are never chosen, whatever is put there falls off. */
export const isBed = (k: PartKind): boolean => k !== 'bamboo' && FLAT.has(k);
/** On how many sides goods on this cell could slide over an edge: neither a wall there nor more floor. */
const brinks = (at: ReadonlySet<string>, p: Vec): number => [0, 1, 4, 5].filter((d) => !at.has(cellKey(p.x + DIRS[d].x, p.y + 1, p.z + DIRS[d].z)) && !at.has(cellKey(p.x + DIRS[d].x, p.y, p.z + DIRS[d].z))).length;
/** A floor for goods with nothing round it: they slide off as soon as it moves, unless clamps or boxes hold them. */
export function rimless(parts: readonly Pick<Part, 'kind' | 'x' | 'y' | 'z'>[]): boolean {
  if (parts.some((p) => p.kind === 'clamp' || p.kind === 'icebox')) return false;
  const at = new Set(parts.map((p) => cellKey(p.x, p.y, p.z)));
  const free = parts.filter((p) => isBed(p.kind) && !at.has(cellKey(p.x, p.y + 1, p.z)));
  return free.length >= 4 && free.filter((p) => brinks(at, p) > 0).length > free.length * 0.4;
}

/** The floor goods can stand on, and on how many sides of a cell they could slide off. `post`: the post of a propeller beside the deck, which is no place for goods unless somebody points right at it. */
export function bedCells(parts: readonly Part[], g: number): { p: Part; open: number; post: boolean }[] {
  const at = new Set(parts.map((p) => cellKey(p.x, p.y, p.z)));
  const bare = parts.filter((p) => p.g === g && isBed(p.kind) && !at.has(cellKey(p.x, p.y + 1, p.z))).map((p) => ({ p, open: brinks(at, p) }));
  const deck = bare.some((f) => f.open < 3);
  return bare.map((f) => ({ ...f, post: deck && f.open > 2 }));
}

const topOf = (p: Part, pose: Pose): Vec => add(pose.p, rotate(pose.q, v3(p.x * CELL, (p.y + 0.5) * CELL, p.z * CELL)));
/** What goods would stand on there: the cell, or once on top of other goods, but no higher. */
function free(top: Vec, goods: readonly { p: Vec; r: number }[], r: number): { foot: Vec; high: boolean } | null {
  const over = (y: number): { p: Vec; r: number } | undefined => goods.find((i) => Math.hypot(i.p.x - top.x, i.p.z - top.z) < i.r + r - 0.05 && i.p.y + i.r > y + 0.03 && i.p.y - i.r < y + 2 * r - 0.03);
  const below = over(top.y);
  if (!below) return { foot: top, high: false };
  if (Math.hypot(below.p.x - top.x, below.p.z - top.z) > 0.15) return null;
  const foot = v3(top.x, below.p.y + below.r, top.z);
  return over(foot.y) ? null : { foot, high: true };
}
/** Whether goods of this size would find room anywhere on its deck, for hands long enough. */
export function bedRoom(parts: readonly Part[], g: number, pose: Pose, goods: readonly { p: Vec; r: number }[], r: number): boolean {
  return r <= FITS && bedCells(parts, g).some(({ p, post }) => !post && !!free(topOf(p, pose), goods, r));
}

/**
 * Finds room on the bed of a vehicle for goods in hand: the free cell nearest to `aim`, with walls round it rather than at an open edge.
 * When the floor is full they go on top of other goods. `sure`: somebody points at `aim`, and has not only looked that way.
 */
export function bedSlot(parts: readonly Part[], g: number, pose: Pose, goods: Iterable<{ p: Vec; r: number }>, aim: Vec, me: Vec, r: number, sure = true): Slot | null {
  if (r > FITS) return null;
  const near = [...goods].filter((i) => dist(i.p, me) < BED_REACH + 1);
  let best: Slot | null = null;
  let low = Infinity;
  for (const { p, open, post } of bedCells(parts, g)) {
    const top = topOf(p, pose);
    const off = Math.hypot(top.x - aim.x, top.z - aim.z);
    if ((post && !sure) || off > (post ? CELL * 0.8 : STRAY)) continue;
    const spot = free(top, near, r);
    if (!spot) continue;
    const { foot, high } = spot;
    const cost = off + 0.35 * open + (high ? 3 : 0);
    const mid = v3(foot.x, foot.y + r + 0.01, foot.z);
    if (cost >= low || foot.y > me.y + 1.1 || foot.y < me.y - 2 || dist(mid, me) > BED_REACH) continue;
    low = cost;
    best = { at: mid, foot, yaw: yawOf(pose.q) };
  }
  return best;
}
