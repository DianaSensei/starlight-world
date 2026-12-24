import { CELL, cellKey, DIRS, type Dir } from './grid';
import { kgOf, partDef } from './parts';
import type { Part } from './construct';

const G = 9.81;

export interface Stress {
  /** Load over capacity at the joint that holds each part (1 = about to break). */
  ratio: Map<number, number>;
  /** The part each part hangs from. */
  parent: Map<number, number>;
}

/**
 * Bending analysis of one rigid body that stands on foundations. Every part finds the shortest way to a foundation;
 * weights and live loads add up along that tree, and each sideways joint carries the bending moment of what hangs on it.
 * Joints stacked on top of each other work as one deeper beam, whose strength grows with the square of its depth.
 * `stands`: parts that lie on something, for a body without foundations.
 */
export function analyse(parts: readonly Part[], load?: ReadonlyMap<number, number>, stands?: ReadonlySet<number>): Stress {
  const at = new Map(parts.map((p) => [cellKey(p.x, p.y, p.z), p]));
  const cost = new Map<Part, number>();
  const parent = new Map<Part, Part>();
  const heap: Part[] = [];
  for (const p of parts) {
    if (p.kind !== 'foundation' && !stands?.has(p.id)) continue;
    cost.set(p, 0);
    heap.push(p);
  }
  // Small bucket queue: costs are multiples of 0.1.
  const buckets: Part[][] = [heap];
  const push = (p: Part, c: number): void => {
    const i = Math.round(c * 10);
    (buckets[i] ??= []).push(p);
  };
  const order: Part[] = [];
  const done = new Set<Part>();
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    if (!b) continue;
    for (let j = 0; j < b.length; j++) {
      const p = b[j];
      if (done.has(p)) continue;
      done.add(p);
      order.push(p);
      for (let d = 0; d < 6; d++) {
        const v = DIRS[d];
        const n = at.get(cellKey(p.x + v.x, p.y + v.y, p.z + v.z));
        if (!n || done.has(n)) continue;
        const c = (cost.get(p) ?? 0) + (d === 2 ? 1 : d === 3 ? 2.5 : 2.2);
        if (c < (cost.get(n) ?? Infinity) - 1e-9) {
          cost.set(n, c);
          parent.set(n, p);
          push(n, c);
        }
      }
    }
  }
  const sum = new Map<Part, { m: number; x: number; z: number }>();
  for (const p of parts) {
    const m = kgOf(p) + (load?.get(p.id) ?? 0);
    sum.set(p, { m, x: m * p.x, z: m * p.z });
  }
  const moment = new Map<Part, number>();
  for (let i = order.length - 1; i >= 0; i--) {
    const p = order[i];
    const up = parent.get(p);
    if (!up) continue;
    const s = sum.get(p)!;
    const jx = (p.x + up.x) / 2;
    const jz = (p.z + up.z) / 2;
    moment.set(p, Math.hypot(s.x - s.m * jx, s.z - s.m * jz) * CELL * G);
    const q = sum.get(up)!;
    q.m += s.m;
    q.x += s.x;
    q.z += s.z;
  }
  const holds = (a: Part, b: Part): number => Math.min(partDef(a.kind).strength, partDef(b.kind).strength);
  const ratio = new Map<number, number>();
  const parentId = new Map<number, number>();
  for (const p of parts) {
    const up = parent.get(p);
    if (!up) {
      ratio.set(p.id, done.has(p) ? 0 : 9);
      continue;
    }
    parentId.set(p.id, up.id);
    // Joints side by side take as much each as they are strong: n equal ones hold n² times what one does, and a weak one beside a strong one is not torn off alone.
    const cap = holds(p, up);
    let root = Math.sqrt(cap);
    let total = moment.get(p)!;
    if (up.y !== p.y) {
      // Standing joints: every touching pair along the bending direction resists together.
      const w = sum.get(p)!;
      const alongX = Math.abs(w.x - w.m * p.x) >= Math.abs(w.z - w.m * p.z);
      let best = cap;
      for (const s of [1, -1])
        for (let j = 1; j < 10; j++) {
          const ox = alongX ? s * j : 0;
          const oz = alongX ? 0 : s * j;
          const a = at.get(cellKey(p.x + ox, p.y, p.z + oz));
          const b = at.get(cellKey(up.x + ox, up.y, up.z + oz));
          if (!a || !b) break;
          const c = holds(a, b);
          best = Math.max(best, c);
          root += Math.sqrt(c);
          if (parent.get(a) === b) total += moment.get(a)!;
        }
      ratio.set(p.id, total / Math.max(2 * best, root * root));
      continue;
    }
    // Neighbouring joints in the same cut share the load: depth counts squared, width counts once.
    const dx = p.x - up.x;
    const dz = p.z - up.z;
    let shared = 0;
    for (const s of [1, -1])
      for (let j = 1; j < 10; j++) {
        const a = at.get(cellKey(p.x, p.y + s * j, p.z));
        const b = at.get(cellKey(up.x, up.y + s * j, up.z));
        if (!a || !b) break;
        root += Math.sqrt(holds(a, b));
        if (parent.get(a) === b) total += moment.get(a)!;
      }
    let wide = cap;
    for (const s of [1, -1])
      for (let j = 1; j < 4; j++) {
        const a = at.get(cellKey(p.x + s * j * dz, p.y, p.z + s * j * dx));
        const b = at.get(cellKey(up.x + s * j * dz, up.y, up.z + s * j * dx));
        if (!a || !b) break;
        wide += holds(a, b);
        if (parent.get(a) === b) shared += moment.get(a)!;
      }
    ratio.set(p.id, (total + shared) / (root * root * (wide / cap)));
  }
  return { ratio, parent: parentId };
}

/** A bean with a crate in its arms, kg. */
export const WALKER = 27;
/** The cart of the plans with eight crates and a driver: kilos on each wheel, and cells between the wheels, along and across. */
export const CART = { kg: 83, along: 4, across: 6 } as const;
const PROBE = 100;

/**
 * What a frame can take on top of its own weight. `stand` are the parts somebody may stand on, tried one by one.
 * `kg` is for the weakest spot, 0 when the frame cannot even hold itself; `ratio` says how loaded a joint is at worst with so many kilos.
 */
export function spare(parts: readonly Part[], stand: readonly Part[]): { kg: number; ratio: (id: number, kg: number) => number } {
  const own = analyse(parts).ratio;
  const rise = new Map<number, number>();
  let kg = Infinity;
  for (const on of stand) {
    for (const [id, v] of analyse(parts, new Map([[on.id, PROBE]])).ratio) {
      const a = own.get(id) ?? 0;
      // Nine means that it hangs in the air.
      if (v >= 9 || a >= 9) continue;
      const up = (v - a) / PROBE;
      if (up > (rise.get(id) ?? 0)) rise.set(id, up);
      if (a >= 1) kg = 0;
      else if (up > 0) kg = Math.min(kg, (1 - a) / up);
    }
  }
  return { kg, ratio: (id, k) => (own.get(id) ?? 0) + (rise.get(id) ?? 0) * k };
}

/**
 * Rolls a loaded cart along the longer side of a deck and gives the highest load over capacity on the way (1 = something breaks).
 * Infinity when the deck is too narrow for its wheels. `looks` is how many places it may try.
 */
export function cartOver(parts: readonly Part[], deck: readonly Part[], looks = 24): number {
  const at = new Map(deck.map((p) => [`${p.x},${p.z}`, p]));
  const span = (k: 'x' | 'z'): [number, number] => [Math.min(...deck.map((p) => p[k])), Math.max(...deck.map((p) => p[k]))];
  const sides = { x: span('x'), z: span('z') };
  const [u, v] = sides.x[1] - sides.x[0] >= sides.z[1] - sides.z[0] ? (['x', 'z'] as const) : (['z', 'x'] as const);
  const room = sides[v][1] - sides[v][0] - CART.across;
  if (room < 0) return Infinity;
  const lanes = [...new Set([0, room >> 1, room])];
  const way = sides[u][1] - sides[u][0] + CART.along;
  const step = Math.max(1, Math.ceil((way * lanes.length) / looks));
  let worst = 0;
  for (const lane of lanes)
    for (let i = step >> 1; i <= way; i += step) {
      const load = new Map<number, number>();
      for (const du of [0, -CART.along])
        for (const dv of [0, CART.across]) {
          const a = sides[u][0] + i + du;
          const b = sides[v][0] + lane + dv;
          const p = at.get(u === 'x' ? `${a},${b}` : `${b},${a}`);
          if (p) load.set(p.id, CART.kg);
        }
      if (load.size) for (const r of analyse(parts, load).ratio.values()) if (r < 9) worst = Math.max(worst, r);
    }
  return worst;
}

/** A deck level with the foundations at its ends, long enough to be a way across something. */
export function bridgeDeck(parts: readonly Part[], y: number): Part[] | null {
  if (!parts.some((p) => p.y === y && p.kind === 'foundation')) return null;
  const deck = parts.filter((p) => p.y === y && p.kind !== 'foundation');
  const long = (k: 'x' | 'z'): number => deck.reduce((m, p) => Math.max(m, p[k]), -Infinity) - deck.reduce((m, p) => Math.min(m, p[k]), Infinity);
  return Math.max(long('x'), long('z')) < 7 ? null : deck;
}

/**
 * The part of a bridge that should get a pier next: the one farthest from everything that holds it up.
 * Null when a bean with a crate gets over, and a loaded cart too where the bridge is wide enough.
 */
export function weakSpot(parts: readonly Part[], deck: readonly Part[], looks = 24): Part | null {
  const over = cartOver(parts, deck, looks);
  const every = Math.max(1, Math.ceil(deck.length / looks));
  if (over < Infinity ? over < 1 : spare(parts, deck.filter((_, i) => i % every === 0)).kg >= WALKER) return null;
  const held = parts.filter((p) => p.kind === 'foundation');
  const mid = (k: 'x' | 'z'): number => deck.reduce((n, p) => n + p[k], 0) / deck.length;
  const c = { x: mid('x'), z: mid('z') };
  // Of equal ones the nearest to the middle.
  const far = (p: Part): number => held.reduce((m, f) => Math.min(m, Math.hypot(f.x - p.x, f.z - p.z)), Infinity) - 0.01 * Math.hypot(p.x - c.x, p.z - c.z);
  let best: Part | null = null;
  let top = 0.5;
  for (const p of deck) {
    const v = far(p);
    if (v <= top) continue;
    top = v;
    best = p;
  }
  return best;
}

/** Ids of the parts that fall when the joint above `id` breaks. */
export function hangingFrom(id: number, s: Stress, parts: readonly Part[]): Set<number> {
  const out = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of parts) {
      const up = s.parent.get(p.id);
      if (!out.has(p.id) && up !== undefined && out.has(up)) {
        out.add(p.id);
        grew = true;
      }
    }
  }
  return out;
}

export const dirBetween = (a: Part, b: Part): Dir | -1 => {
  for (let d = 0; d < 6; d++) {
    const v = DIRS[d];
    if (b.x - a.x === v.x && b.y - a.y === v.y && b.z - a.z === v.z) return d as Dir;
  }
  return -1;
};
