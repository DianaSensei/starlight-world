import { CELL, cellKey, DIRS, type Dir } from './grid';
import type { Vec } from './math';
import { kgOf, partDef } from './parts';
import type { Part } from './construct';

const G = 9.81;

export interface Stress {
  /** Load over capacity at the joint that holds each part (1 = about to break). */
  ratio: Map<number, number>;
  /** The part each part hangs from. */
  parent: Map<number, number>;
}

/** Joints that bend together: the parts they hold, by index, and what they take between them, N·m. */
interface Cut {
  with: number[];
  hold: number;
}
/** One way for weight to get to the ground: every part hangs from one other. */
interface Way {
  /** The part each one hangs from, by index: -1 for what stands by itself, -2 for what hangs in the air. */
  up: Int32Array;
  /** From what stands by itself outwards. */
  order: Int32Array;
  /** Weight and place of each part, and the middle of the joint that holds it, in cells. */
  own: { kg: Float64Array; x: Float64Array; z: Float64Array; jx: Float64Array; jz: Float64Array };
  /** The joint that holds each part. One that stands upright bends along x or along z, and has others beside it for each. */
  cuts: (Cut | { x: Cut; z: Cut } | null)[];
}
/**
 * How one rigid body hangs together. That does not depend on what stands on it, so one frame answers for many loads.
 * One that lies on the ground has two ways to carry them, by the ground and by its foundations alone, and the one that is easier
 * on the joints counts: a structure holds for as long as weight finds a way that they can bear. So the ground never makes it weaker.
 */
export interface Frame {
  parts: readonly Part[];
  ways: readonly Way[];
}

/** Uneven ground still holds a block up that is this far above it, metres. */
export const SINK = 0.15;
/** Where a block feels for the ground, metres from its middle: the rim of a bank under one of its corners is enough. */
const FEEL = [[0, 0], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2]] as const;
/**
 * Parts that lie on the ground or sit in it: that carries them as well as a foundation does. `at` tells where in the world a part is.
 */
export function lying(parts: readonly Part[], at: (p: Part) => Vec, ground: (x: number, y: number, z: number) => number): Set<number> {
  const on = new Set<number>();
  for (const p of parts) {
    const c = at(p);
    if (FEEL.some(([x, z]) => ground(c.x + x, c.y + 1, c.z + z) > c.y - CELL / 2 - SINK)) on.add(p.id);
  }
  return on;
}

/**
 * Every part finds the shortest way to something that stands by itself; weights and live loads add up along that tree, and each
 * sideways joint carries the bending moment of what hangs on it. Joints stacked on top of each other work as one deeper beam,
 * whose strength grows with the square of its depth.
 * `stands`: parts that lie on something, besides the foundations.
 */
export function frameOf(parts: readonly Part[], stands?: ReadonlySet<number>): Frame {
  const low = { x: Infinity, y: Infinity, z: Infinity };
  const top = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const p of parts) for (const k of ['x', 'y', 'z'] as const) {
    low[k] = Math.min(low[k], p[k]);
    top[k] = Math.max(top[k], p[k]);
  }
  // Numbers one free cell around everything, so that a neighbour never wraps round to the other side.
  const [ny, nz] = [top.y - low.y + 21, top.z - low.z + 21];
  const key = (x: number, y: number, z: number): number => ((x - low.x + 10) * ny + (y - low.y + 10)) * nz + (z - low.z + 10);
  const cells = new Map<number, number>();
  parts.forEach((p, i) => cells.set(key(p.x, p.y, p.z), i));
  const at = (x: number, y: number, z: number): number => cells.get(key(x, y, z)) ?? -1;
  const stone = (p: Part): boolean => p.kind === 'foundation';
  const bare = wayOf(parts, at, stone);
  if (!stands || !parts.some((p) => stands.has(p.id) && !stone(p))) return { parts, ways: [bare] };
  const both = wayOf(parts, at, (p) => stone(p) || stands.has(p.id));
  // What only the ground holds up has no other way.
  return { parts, ways: both.order.length > bare.order.length ? [both] : [both, bare] };
}
/** `at` gives the index of the part in a cell, -1 for none; `firm` says which ones stand by themselves. */
function wayOf(parts: readonly Part[], at: (x: number, y: number, z: number) => number, firm: (p: Part) => boolean): Way {
  const up = new Int32Array(parts.length).fill(-2);
  const cost = new Float64Array(parts.length).fill(Infinity);
  const done = new Uint8Array(parts.length);
  // Small bucket queue: costs are multiples of 0.1.
  const buckets: number[][] = [[]];
  parts.forEach((p, i) => {
    if (!firm(p)) return;
    cost[i] = 0;
    up[i] = -1;
    buckets[0].push(i);
  });
  const order: number[] = [];
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    if (!b) continue;
    for (let j = 0; j < b.length; j++) {
      const p = b[j];
      if (done[p]) continue;
      done[p] = 1;
      order.push(p);
      const { x, y, z } = parts[p];
      for (let d = 0; d < 6; d++) {
        const v = DIRS[d];
        const n = at(x + v.x, y + v.y, z + v.z);
        if (n < 0 || done[n]) continue;
        const c = cost[p] + (d === 2 ? 1 : d === 3 ? 2.5 : 2.2);
        if (c >= cost[n] - 1e-9) continue;
        cost[n] = c;
        up[n] = p;
        (buckets[Math.round(c * 10)] ??= []).push(n);
      }
    }
  }
  const strong = parts.map((p) => partDef(p.kind).strength);
  /** The joints beside that of `p`, step by step along `v` and back, for as long as there are parts on both sides. */
  const beside = (p: Part, q: Part, v: Vec, most: number, each: (hold: number, a: number, hangs: boolean) => void): void => {
    for (const s of [1, -1])
      for (let j = s; Math.abs(j) < most; j += s) {
        const a = at(p.x + j * v.x, p.y + j * v.y, p.z + j * v.z);
        const b = at(q.x + j * v.x, q.y + j * v.y, q.z + j * v.z);
        if (a < 0 || b < 0) break;
        each(Math.min(strong[a], strong[b]), a, up[a] === b);
      }
  };
  const cuts = parts.map((p, i): Way['cuts'][number] => {
    if (up[i] < 0) return null;
    const q = parts[up[i]];
    // Joints side by side take as much each as they are strong: n equal ones hold n² times what one does, and a weak one beside a strong one is not torn off alone.
    const cap = Math.min(strong[i], strong[up[i]]);
    if (q.y !== p.y) {
      // Standing joints: every touching pair along the bending direction resists together.
      const along = (v: Vec): Cut => {
        const cut: Cut = { with: [i], hold: 0 };
        let [root, best] = [Math.sqrt(cap), cap];
        beside(p, q, v, 10, (c, a, hangs) => {
          best = Math.max(best, c);
          root += Math.sqrt(c);
          if (hangs) cut.with.push(a);
        });
        cut.hold = Math.max(2 * best, root * root);
        return cut;
      };
      return { x: along(DIRS[0]), z: along(DIRS[4]) };
    }
    // Neighbouring joints in the same cut share the load: depth counts squared, width counts once.
    const cut: Cut = { with: [i], hold: 0 };
    let [root, wide] = [Math.sqrt(cap), cap];
    beside(p, q, DIRS[2], 10, (c, a, hangs) => {
      root += Math.sqrt(c);
      if (hangs) cut.with.push(a);
    });
    beside(p, q, p.x === q.x ? DIRS[0] : DIRS[4], 4, (c, a, hangs) => {
      wide += c;
      if (hangs) cut.with.push(a);
    });
    cut.hold = root * root * (wide / cap);
    return cut;
  });
  const own = { kg: new Float64Array(parts.length), x: new Float64Array(parts.length), z: new Float64Array(parts.length), jx: new Float64Array(parts.length), jz: new Float64Array(parts.length) };
  parts.forEach((p, i) => {
    const q = parts[up[i]] ?? p;
    [own.kg[i], own.x[i], own.z[i], own.jx[i], own.jz[i]] = [kgOf(p), p.x, p.z, (p.x + q.x) / 2, (p.z + q.z) / 2];
  });
  return { up, order: Int32Array.from(order), own, cuts };
}

/** Kilos on parts, by index. */
type Load = ReadonlyMap<number, number>;
/** Room to work in, kept from one load to the next: what hangs on each joint, and how much it bends there. */
let room = { m: new Float64Array(0), x: new Float64Array(0), z: new Float64Array(0), bend: new Float64Array(0) };
/** Load over capacity at the joint that holds each part, by index, 9 for what hangs in the air. */
function bend({ up, order, own, cuts }: Way, load: Load): Float64Array {
  const n = up.length;
  if (room.m.length < n) room = { m: new Float64Array(n * 2), x: new Float64Array(n * 2), z: new Float64Array(n * 2), bend: new Float64Array(n * 2) };
  const { m, x, z, bend: moment } = room;
  for (let i = 0; i < n; i++) {
    m[i] = own.kg[i];
    x[i] = own.kg[i] * own.x[i];
    z[i] = own.kg[i] * own.z[i];
  }
  for (const [i, kg] of load) {
    m[i] += kg;
    x[i] += kg * own.x[i];
    z[i] += kg * own.z[i];
  }
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k];
    const u = up[i];
    if (u < 0) continue;
    const dx = x[i] - m[i] * own.jx[i];
    const dz = z[i] - m[i] * own.jz[i];
    moment[i] = Math.sqrt(dx * dx + dz * dz) * CELL * G;
    m[u] += m[i];
    x[u] += x[i];
    z[u] += z[i];
  }
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let cut = cuts[i];
    if (!cut) {
      out[i] = up[i] === -1 ? 0 : 9;
      continue;
    }
    // What bends neither way must not be sent one way or the other by the last digit.
    if ('x' in cut) cut = Math.abs(x[i] - m[i] * own.x[i]) >= Math.abs(z[i] - m[i] * own.z[i]) - 1e-6 ? cut.x : cut.z;
    let sum = 0;
    for (const j of cut.with) sum += moment[j];
    out[i] = sum / cut.hold;
  }
  return out;
}
const NOTHING: Load = new Map();
/** The worst joint. A joint needs a moment to give in: with a second load that follows the first, what breaks it is too much in both. */
function topOf({ up }: Way, a: Float64Array, b = a): number {
  let top = 0;
  for (let i = 0; i < up.length; i++) if (up[i] >= 0) top = Math.max(top, Math.min(a[i], b[i]));
  return top;
}
/** What a load does to the joints of a frame, going the way that is easiest on them. */
function carry(f: Frame, load: Load): { way: Way; each: Float64Array } {
  const all = f.ways.map((way) => {
    const each = bend(way, load);
    return { way, each, top: topOf(way, each) };
  });
  // Between two that are as good as equal the last digit must not decide.
  return all.reduce((a, b) => (b.top < a.top - 1e-6 ? b : a));
}

/** How loaded a frame is with so many kilos on parts, by id. */
export function stressOf(f: Frame, load: ReadonlyMap<number, number> = NOTHING): Stress {
  const on = new Map<number, number>();
  if (load.size) f.parts.forEach((p, i) => load.has(p.id) && on.set(i, load.get(p.id)!));
  const { way, each } = carry(f, on);
  const out: Stress = { ratio: new Map(), parent: new Map() };
  f.parts.forEach((p, i) => {
    out.ratio.set(p.id, each[i]);
    if (way.up[i] >= 0) out.parent.set(p.id, f.parts[way.up[i]].id);
  });
  return out;
}
/** Both in one go, for a body that is looked at once. */
export const analyse = (parts: readonly Part[], load?: ReadonlyMap<number, number>, stands?: ReadonlySet<number>): Stress => stressOf(frameOf(parts, stands), load);

/** A bean with a crate in its arms, kg. */
export const WALKER = 27;
/** The cart of the plans with eight crates and a driver: kilos on each wheel, and cells between the wheels, along and across. */
export const CART = { kg: 83, along: 4, across: 6 } as const;
/** A real cart jolts and leans on one wheel more than on the others: a way that would be loaded further than this without that may lose blocks. */
export const FIRM = 0.9;
/** Two beans with an iron crate between them: kilos on the feet of each, and cells from one to the other. */
const CREW = { kg: 47, along: 3 } as const;
const PROBE = 100;
/** Places on a deck that are tried when nobody says how many. */
const LOOKS = 160;
/** Not more than so many of them, spread evenly. */
export const some = <T>(all: readonly T[], most: number): T[] => {
  const every = Math.max(1, Math.ceil(all.length / most));
  return all.filter((_, i) => i % every === 0);
};

/**
 * What a frame can take on top of its own weight. `stand` are the parts somebody may stand on, tried one by one.
 * `kg` is for the weakest spot, 0 when the frame cannot even hold itself; `ratio` says how loaded a joint is at worst with so many kilos.
 */
export function spare(f: Frame, stand: readonly Part[]): { kg: number; ratio: (id: number, kg: number) => number } {
  const at = new Map(f.parts.map((p, i) => [p.id, i]));
  // `rise`: how much more loaded each joint is per kilo, at the worst of the places that this way is the better one for.
  const ways = f.ways.map((way) => ({ way, own: bend(way, NOTHING), rise: null as Float64Array | null }));
  let kg = Infinity;
  for (const on of stand) {
    const load = new Map([[at.get(on.id)!, PROBE]]);
    const [best] = ways.map((w) => {
      const more = bend(w.way, load);
      let most = Infinity;
      for (let i = 0; i < more.length; i++) {
        more[i] = w.way.up[i] < 0 ? 0 : (more[i] - w.own[i]) / PROBE;
        if (w.way.up[i] >= 0 && w.own[i] >= 1) most = 0;
        else if (more[i] > 0) most = Math.min(most, (1 - w.own[i]) / more[i]);
      }
      return { w, more, most };
    }).sort((a, b) => b.most - a.most);
    kg = Math.min(kg, best.most);
    const rise = (best.w.rise ??= new Float64Array(f.parts.length));
    for (let i = 0; i < rise.length; i++) rise[i] = Math.max(rise[i], best.more[i]);
  }
  const ratio = (id: number, k: number): number => {
    const i = at.get(id);
    return i === undefined ? 0 : Math.max(0, ...ways.map(({ own, rise }) => (rise ? own[i] + rise[i] * k : 0)));
  };
  return { kg, ratio };
}

/** What a frame has to bear: one load, or two of which the second follows the first. */
type Trial = readonly [Load, Load?];
/** What loads do to each joint, by way. Worked out once for a frame. */
type Known = Map<Load, Float64Array[]>;
/** Load over capacity at the worst joint in a trial, going the way that is easiest on them. */
function bear(f: Frame, [first, then = first]: Trial, known: Known): number {
  const [a, b] = [first, then].map((l) => known.get(l) ?? known.set(l, f.ways.map((way) => bend(way, l))).get(l)!);
  return Math.min(...f.ways.map((way, k) => topOf(way, a[k], b[k])));
}
/** A full cart rolls along the longer side of a deck, half a metre at a time; nothing when that is too narrow for its wheels. */
function cartOn(parts: readonly Part[], deck: readonly Part[], looks: number): Trial[] | null {
  const on = new Set(deck);
  const at = new Map<string, number>();
  parts.forEach((p, i) => on.has(p) && at.set(`${p.x},${p.z}`, i));
  const span = (k: 'x' | 'z'): [number, number] => [Math.min(...deck.map((p) => p[k])), Math.max(...deck.map((p) => p[k]))];
  const sides = { x: span('x'), z: span('z') };
  const [u, v] = sides.x[1] - sides.x[0] >= sides.z[1] - sides.z[0] ? (['x', 'z'] as const) : (['z', 'x'] as const);
  const room = sides[v][1] - sides[v][0] - CART.across;
  if (room < 0) return null;
  const lanes = [...new Set([0, room >> 1, room])];
  const way = sides[u][1] - sides[u][0] + CART.along;
  const step = Math.max(1, Math.ceil((way * lanes.length) / looks));
  return lanes.flatMap((lane) => {
    const run: Load[] = [];
    for (let i = step >> 1; i <= way; i += step) {
      const load = new Map<number, number>();
      for (const du of [0, -CART.along])
        for (const dv of [0, CART.across]) {
          const a = sides[u][0] + i + du;
          const b = sides[v][0] + lane + dv;
          const p = at.get(u === 'x' ? `${a},${b}` : `${b},${a}`);
          if (p !== undefined) load.set(p, CART.kg);
        }
      run.push(load);
    }
    return step > 1 ? run.map((l): Trial => [l]) : run.slice(1).map((l, i): Trial => [run[i], l]);
  });
}
/** A bean with a crate stands on each of these parts in turn, for as long as it likes. */
function walkOn(parts: readonly Part[], deck: readonly Part[]): Trial[] {
  const on = new Set(deck);
  return parts.flatMap((p, i) => (on.has(p) ? [[new Map([[i, WALKER]])]] : []));
}
/** Two who carry something together walk along it one behind the other, on any row; at the ends one of them is off it. */
function crewOn(parts: readonly Part[], deck: readonly Part[], looks: number): Trial[] {
  const at = new Map(parts.map((p, i) => [cellKey(p.x, p.y, p.z), i]));
  const long = (k: 'x' | 'z'): number => Math.max(...deck.map((p) => p[k])) - Math.min(...deck.map((p) => p[k]));
  const [dx, dz] = long('x') >= long('z') ? [CREW.along, 0] : [0, CREW.along];
  return some(deck, looks).map((p) => {
    const next = at.get(cellKey(p.x + dx, p.y, p.z + dz));
    return [new Map([[at.get(cellKey(p.x, p.y, p.z))!, CREW.kg], ...(next === undefined ? [] : [[next, CREW.kg] as const])])];
  });
}

/**
 * Rolls a loaded cart along a deck and gives the highest load over capacity on the way (1 = something breaks).
 * Infinity when the deck is too narrow for it. `looks` is how many places it may try.
 */
export function cartOver(f: Frame, deck: readonly Part[], looks = LOOKS): number {
  const trials = cartOn(f.parts, deck, looks);
  const known: Known = new Map();
  return trials ? trials.reduce((top, t) => Math.max(top, bear(f, t, known)), 0) : Infinity;
}

/** A deck level with the foundations at its ends, long enough to be a way across something. */
export function bridgeDeck(parts: readonly Part[], y: number): Part[] | null {
  if (!parts.some((p) => p.y === y && p.kind === 'foundation')) return null;
  const deck = parts.filter((p) => p.y === y && p.kind !== 'foundation');
  const long = (k: 'x' | 'z'): number => deck.reduce((m, p) => Math.max(m, p[k]), -Infinity) - deck.reduce((m, p) => Math.min(m, p[k]), Infinity);
  return Math.max(long('x'), long('z')) < 7 ? null : deck;
}

/** So many places for a pier are tried all over a deck, fewer for a large bridge, then all around the best of them, each with so many loads. */
const PLACES = { least: 24, most: 64, work: 4000 };
const TRIES = 48;
/** From this much of what it can take a joint counts when places for a pier are compared: it is not yet too much, but near it. The worst ones count most, or a pier that spares many joints a little is put where it breaks one. */
const NEAR = 0.6;
/** Who is to get over: a bean with a crate, two with an iron one between them, or a loaded cart. */
export type Over = 'bean' | 'crew' | 'cart';
interface Search {
  looks?: number;
  over?: Over;
  fits?: (p: Part) => boolean;
  stands?: ReadonlySet<number>;
}
/**
 * The part of a bridge that should get a pier next: the one where that helps most.
 * Null when whoever is to get `over` it does. A cart gets over with a little to spare, and where the bridge is too narrow for one a bean with a crate has to.
 * `fits`: whether a pier can stand under this part, the lowest one there. `stands`: parts that lie on something.
 * On a large bridge that takes longer than one picture may, so it goes step by step.
 */
export function* seekSpot(parts: readonly Part[], deck: readonly Part[], { looks = LOOKS, over = 'cart', fits = () => true, stands }: Search = {}): Generator<void, Part | null> {
  const rolls = over === 'cart' ? cartOn(parts, deck, looks) : null;
  const trials = rolls ?? (over === 'crew' ? crewOn(parts, deck, looks) : walkOn(parts, some(deck, looks)));
  const known: Known = new Map();
  const now = frameOf(parts, stands);
  let weak = false;
  for (const t of trials) {
    weak = bear(now, t, known) >= (rolls ? FIRM : 1);
    if (weak) break;
    yield;
  }
  if (!weak) return null;
  const low = new Map<string, Part>();
  for (const p of parts) if (p.y < (low.get(`${p.x},${p.z}`)?.y ?? Infinity)) low.set(`${p.x},${p.z}`, p);
  const foot = (p: Part): Part => low.get(`${p.x},${p.z}`)!;
  const free = deck.filter((p) => foot(p).kind !== 'foundation' && !stands?.has(foot(p).id) && fits(foot(p)));
  const mid = (k: 'x' | 'z'): number => deck.reduce((n, p) => n + p[k], 0) / deck.length;
  const c = { x: mid('x'), z: mid('z') };
  const loads = some(trials, TRIES).map(([l]) => l);
  let best: Part | null = null;
  let least = Infinity;
  const look = (p: Part): void => {
    const f = frameOf([...parts, { ...p, id: Infinity, kind: 'foundation', y: foot(p).y - 1 }], stands);
    // Of equal ones the nearest to the middle.
    let much = 0.0005 * Math.hypot(p.x - c.x, p.z - c.z);
    for (let k = 0; k < loads.length; k++) {
      const { way, each } = carry(f, loads[k]);
      for (let i = 0; i < each.length; i++) if (way.up[i] >= 0 && each[i] > NEAR) much += (each[i] - NEAR) ** 3;
      if (much < least) continue;
      // What was too much here is likely too much for the next place as well, so that comes first.
      loads.unshift(...loads.splice(k, 1));
      return;
    }
    least = much;
    best = p;
  };
  const wide = some(free, Math.max(PLACES.least, Math.min(PLACES.most, PLACES.work / parts.length)));
  for (const p of wide) yield look(p);
  const at = best as Part | null;
  if (at && wide.length < free.length) for (const p of free) if (Math.abs(p.x - at.x) < 3 && Math.abs(p.z - at.z) < 3 && !wide.includes(p)) yield look(p);
  return best;
}
/** The same in one go. */
export function weakSpot(parts: readonly Part[], deck: readonly Part[], how?: Search): Part | null {
  const search = seekSpot(parts, deck, how);
  let step = search.next();
  while (!step.done) step = search.next();
  return step.value;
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
