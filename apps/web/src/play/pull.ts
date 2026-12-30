import type { ConView } from '@starlight/net';
import { add, bridgeDeck, cartOver, CELL, cellKey, clamp, DIRS, frameOf, isJoint, isPlank, isWheel, lying, PROP, qConj, rotate, ROW_MAX, ROW_SPAN, seekSpot, some, spare, sub, v3, WALKER, type Cell, type Command, type Frame, type Over, type Part, type PartKind, type Quat, type Terrain, type Vec } from '@starlight/sim';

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

/** Milliseconds of each picture for what is looked for a little at a time. */
const SHARE = 2;
/** Blocks below the top one that still make a deck and not a wall. */
const THICK = 2;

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

/** Which of these parts, in the cells of `c`, the ground carries. */
function grounded(terrain: Terrain, c: ConView, parts: readonly Part[]): Set<number> {
  const b = c.bodies.get(parts[0]?.g);
  return b ? lying(parts, (p) => add(b.p, rotate(b.q, v3(p.x * CELL, p.y * CELL, p.z * CELL))), (x, y, z) => terrain.ground(x, y, z)) : new Set();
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
export function strengthOf(terrain: Terrain, c: ConView, others: Iterable<ConView>, on: number | undefined, kind: PartKind, cells: readonly Cell[]): Strength | null {
  if (!c.anchored || !cells.length || isWheel(kind) || isJoint(kind)) return null;
  const base = c.parts.find((p) => p.kind === 'foundation');
  if (!base || c.byId.get(on ?? -1)?.g !== base.g) return null;
  const mine: Part[] = cells.map((q, i) => ({ id: -1 - i, kind, x: q.x, y: q.y, z: q.z, dir: 2, yaw: 0, g: base.g, paint: 0, cfg: 0 }));
  const parts = [...frameWith(c, others, cells), ...mine];
  // A new pier is judged by what it does for the deck.
  const deck = kind === 'foundation' ? parts.filter((p) => p.kind !== 'foundation' && !c.cells.get(p.x, p.y + 1, p.z)) : mine;
  if (!deck.length) return null;
  const f = frameOf(parts, grounded(terrain, c, parts));
  const { kg, ratio } = spare(f, some(deck, looksFor(parts)));
  return { kg, each: mine.map((p) => clamp(ratio(p.id, WALKER), 0, 1)), over: rolls(f, mine) };
}

/** Every place on a bridge is tried, fewer in a large building. */
const looksFor = (parts: readonly Part[]): number => clamp(Math.round(60000 / parts.length), 12, 160);

/** Tries a cart on the deck that the new cells belong to or hold up. */
function rolls(f: Frame, mine: readonly Part[]): number | undefined {
  const { parts } = f;
  const [a] = mine;
  if (mine.some((p) => p.y !== a.y)) return undefined;
  const deck = bridgeDeck(parts, Math.max(...parts.filter((p) => p.x === a.x && p.z === a.z).map((p) => p.y)));
  return deck ? cartOver(f, deck, looksFor(parts)) : undefined;
}

/**
 * A deck with open air below: a foundation goes under it, as a pier. Gives the lowest block there, for a deck may be a few thick,
 * and how high that hangs, m.
 */
export function belly(terrain: Terrain, c: ConView, on: Part): { part: Part; air: number } | null {
  const body = c.bodies.get(on.g);
  if (!body || body.q.w < 0.9999) return null;
  let part = on;
  for (let n = c.cells.get(on.x, on.y - 1, on.z); n; n = c.cells.get(n.x, n.y - 1, n.z)) part = n;
  if (part.kind === 'foundation' || on.y - part.y > THICK) return null;
  const w = { x: body.p.x + part.x * CELL, y: body.p.y + (part.y - 1) * CELL, z: body.p.z + part.z * CELL };
  const air = w.y - terrain.ground(w.x, w.y, w.z);
  return air > 0.1 ? { part, air } : null;
}

/** Where the bridge that `on` belongs to needs its next pier, in the cells of `c`. `over`: whom it is meant for. `fits`: whether a pier can stand under a part. */
export function* pierSpot(terrain: Terrain, c: ConView, others: Iterable<ConView>, on: Part, over: Over, fits: (p: Part) => boolean): Generator<void, Cell | null> {
  if (!c.anchored || c.parts.find((p) => p.kind === 'foundation')?.g !== on.g) return null;
  const parts = frameWith(c, others, []);
  const deck = bridgeDeck(parts, on.y);
  return deck && (yield* seekSpot(parts, deck, { looks: looksFor(parts), over, fits, stands: grounded(terrain, c, parts) }));
}

/**
 * Which part of a way across wants a pier under it, or a bean with a crate goes down with it. Null when it holds.
 * `hangs`: whether a part is over the gap; the deck is where most of those lie, the upper one of two.
 */
export function* sagOf(terrain: Terrain, c: ConView, hangs: (p: Part) => boolean): Generator<void, Part | null> {
  const parts = frameWith(c, [], []);
  const level = new Map<number, number>();
  for (const p of parts) if (p.kind !== 'foundation' && hangs(p)) level.set(p.y, (level.get(p.y) ?? 0) + 1);
  const [top] = [...level].sort(([a, n], [b, k]) => k - n || b - a);
  return top ? yield* seekSpot(parts, parts.filter((p) => p.y === top[0] && p.kind !== 'foundation'), { looks: looksFor(parts), over: 'bean', fits: hangs, stands: grounded(terrain, c, parts) }) : null;
}

/** An answer that takes longer to find than one picture may: it is looked for a little at a time. */
export class Slowly<T> {
  /** Undefined until it is known. */
  value: T | undefined;
  private key = '';
  private search: Generator<void, T> | null = null;
  /** Goes on with it for a moment, or starts again when the question is another one. */
  ask(key: string, start: () => Generator<void, T>): T | undefined {
    if (key !== this.key) [this.key, this.value, this.search] = [key, undefined, start()];
    for (const until = performance.now() + SHARE; this.search; ) {
      const step = this.search.next();
      if (step.done) [this.value, this.search] = [step.value, null];
      else if (performance.now() > until) break;
    }
    return this.value;
  }
}

/**
 * What to say about new blocks that hang over nothing on a frame without a foundation: they stay where they are put only until
 * somebody walks on them. `at` gives the place of a cell in the world.
 */
export function adrift(terrain: Terrain, c: ConView | undefined, kind: PartKind, cells: readonly Cell[], at: (c: Cell) => Vec): string | undefined {
  if (kind === 'foundation' || c?.anchored || !isPlank([{ kind }, ...(c?.parts ?? [])])) return undefined;
  const mine = new Set(cells.map((q) => cellKey(q.x, q.y, q.z)));
  let wet = false;
  let n = 0;
  for (const q of cells) {
    let { y } = q;
    while (mine.has(cellKey(q.x, y - 1, q.z)) || c?.cells.get(q.x, y - 1, q.z)) y--;
    const p = at({ ...q, y });
    const floor = terrain.ground(p.x, p.y, p.z);
    if (p.y - CELL / 2 - floor <= PROP) continue;
    n++;
    wet ||= floor < -0.3;
  }
  if (!n) return undefined;
  return wet ? 'Dưới là nước mà chưa có móng hay phao: ai bước ra là rơi. Làm cầu thì đặt móng đá trước, làm thuyền thì gắn phao.' : 'Chưa có móng: ai bước ra đây là sàn rơi. Đặt móng đá trước rồi kéo sàn từ móng ra.';
}
