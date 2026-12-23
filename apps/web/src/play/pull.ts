import type { ConView } from '@starlight/net';
import { bridgeDeck, cartOver, CELL, clamp, DIRS, isJoint, isWheel, qConj, rotate, ROW_MAX, ROW_SPAN, spare, sub, WALKER, weakSpot, type Cell, type Command, type Part, type PartKind, type Quat, type Vec } from '@starlight/sim';

export type PlaceCmd = Extract<Command, { c: 'place' }>;
/** The button went down on one cell; until it is let go, the reticle spans a row, a floor or a wall from there. */
export interface Pull {
  cmd: PlaceCmd;
  /** World place of the first cell, the way its grid lies, and how the part stands. */
  p: Vec;
  grid: Quat;
  q: Quat;
  /** Upright instead of flat. */
  stand: boolean;
  /** Where the look came from and went when the button went down: a click with a shaky hand is still one part. */
  eye: Vec;
  dir: Vec;
  moved: boolean;
}

/** Aim that has to change before a click becomes a pull: about two degrees, or a step to the side. */
const ARM_DIR = 0.035;
const ARM_STEP = 0.35;

/** Cells from the first one to the far corner. */
export function spanOf(u: Pull, eye: Vec, dir: Vec): Cell {
  const d = sub(dir, u.dir);
  const e = sub(eye, u.eye);
  if (!u.moved && Math.hypot(d.x, d.y, d.z) < ARM_DIR && Math.hypot(e.x, e.y, e.z) < ARM_STEP) return { x: 0, y: 0, z: 0 };
  u.moved = true;
  const inv = qConj(u.grid);
  const o = rotate(inv, sub(eye, u.p));
  const r = rotate(inv, dir);
  const flat = Math.abs(r.y) > 1e-3 ? -o.y / r.y : -1;
  let a: number;
  let b: number;
  // Looking over the horizon there is no floor to point at: the pull stands up.
  const up = u.stand || flat <= 0;
  const alongX = Math.abs(r.x) >= Math.abs(r.z);
  if (!up) {
    a = (o.x + r.x * flat) / CELL;
    b = (o.z + r.z * flat) / CELL;
  } else {
    const t = alongX ? -o.x / r.x : -o.z / r.z;
    a = t > 0 ? (alongX ? o.z + r.z * t : o.x + r.x * t) / CELL : 0;
    b = t > 0 ? (o.y + r.y * t) / CELL : 0;
  }
  const k = Math.min(1, (ROW_SPAN - 1) / Math.max(1e-6, Math.hypot(a, b)));
  a *= k;
  b *= k;
  // A straight row is easy to hit: the short side only counts from most of a cell on.
  const long = Math.max(Math.abs(a), Math.abs(b));
  const step = (v: number): number => (Math.abs(v) < long && Math.abs(v) < 0.9 ? 0 : Math.round(v));
  let m = step(a);
  let n = step(b);
  while ((Math.abs(m) + 1) * (Math.abs(n) + 1) > ROW_MAX) {
    if (Math.abs(m) >= Math.abs(n)) m -= Math.sign(m);
    else n -= Math.sign(n);
  }
  return !up ? { x: m, y: 0, z: n } : alongX ? { x: 0, y: n, z: m } : { x: m, y: n, z: 0 };
}

/** Parts of one grid, in the cells of `c`: its own frame, and that of other buildings the new cells will join. */
function frameWith(c: ConView, others: Iterable<ConView>, cells: readonly Cell[]): Part[] {
  const root = (x: ConView): number | undefined => x.parts.find((p) => p.kind === 'foundation')?.g;
  const g = root(c)!;
  const home = c.bodies.get(g);
  const out = c.parts.filter((p) => p.g === g);
  if (!home || home.q.w < 0.9999) return out;
  for (const o of others) {
    const h = root(o);
    const b = h === undefined ? undefined : o.bodies.get(h);
    if (o === c || !b || b.q.w < 0.9999) continue;
    const d = [b.p.x - home.p.x, b.p.y - home.p.y, b.p.z - home.p.z].map((v) => v / CELL);
    const [x, y, z] = d.map(Math.round);
    if (Math.abs(d[0] - x) + Math.abs(d[1] - y) + Math.abs(d[2] - z) > 0.03) continue;
    if (!cells.some((q) => DIRS.some((v) => o.cells.get(q.x + v.x - x, q.y + v.y - y, q.z + v.z - z)?.g === h))) continue;
    for (const p of o.parts) if (p.g === h) out.push({ ...p, id: -1e6 - out.length, x: p.x + x, y: p.y + y, z: p.z + z, g });
  }
  return out;
}

export interface Strength {
  /** What the weakest spot can take on top of its own weight, kg; 0 when it cannot even hold itself. */
  kg: number;
  /** Load over capacity at each new cell once a bean with a crate stands there, 0..1. */
  each: number[];
  /** Load over capacity when a loaded cart rolls along this deck; Infinity when the deck is too narrow, nothing when it is no bridge. */
  over?: number;
}
/** What the joints will carry if these parts are added to a building with foundations. */
export function strengthOf(c: ConView, others: Iterable<ConView>, on: number | undefined, kind: PartKind, cells: readonly Cell[]): Strength | null {
  if (!c.anchored || !cells.length || isWheel(kind) || isJoint(kind)) return null;
  const base = c.parts.find((p) => p.kind === 'foundation');
  if (!base || c.byId.get(on ?? -1)?.g !== base.g) return null;
  const mine: Part[] = cells.map((q, i) => ({ id: -1 - i, kind, x: q.x, y: q.y, z: q.z, dir: 2, yaw: 0, g: base.g, paint: 0, cfg: 0 }));
  const parts = [...frameWith(c, others, cells), ...mine];
  // The worst place to stand is not always halfway: a pier moves it. Large buildings get fewer looks.
  const share = parts.length > 260 ? [0.5, 1] : [0.25, 0.5, 0.75, 1];
  // A new pier is judged by what it does for the deck.
  const deck = kind === 'foundation' ? parts.filter((p) => p.kind !== 'foundation' && !c.cells.get(p.x, p.y + 1, p.z)) : mine;
  if (!deck.length) return null;
  const looks = new Set((deck === mine ? share : [0, 0.12, ...share, 0.38, 0.62, 0.88]).map((k) => Math.round((deck.length - 1) * k)));
  const { kg, ratio } = spare(parts, [...looks].map((i) => deck[i]));
  return { kg, each: mine.map((p) => clamp(ratio(p.id, WALKER), 0, 1)), over: rolls(parts, mine) };
}

const looksFor = (parts: readonly Part[]): number => clamp(Math.round(4000 / parts.length), 6, 24);

/** Tries a cart on the deck that the new cells belong to or hold up. */
function rolls(parts: readonly Part[], mine: readonly Part[]): number | undefined {
  const [a] = mine;
  if (mine.some((p) => p.y !== a.y)) return undefined;
  const deck = bridgeDeck(parts, Math.max(...parts.filter((p) => p.x === a.x && p.z === a.z).map((p) => p.y)));
  return deck ? cartOver(parts, deck, looksFor(parts)) : undefined;
}

/** Where the bridge that `on` belongs to needs its next pier, in the cells of `c`. */
export function pierSpot(c: ConView, others: Iterable<ConView>, on: Part): Cell | null {
  if (!c.anchored || c.parts.find((p) => p.kind === 'foundation')?.g !== on.g) return null;
  const parts = frameWith(c, others, []);
  const deck = bridgeDeck(parts, on.y);
  return deck && weakSpot(parts, deck, looksFor(parts));
}
