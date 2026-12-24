import { CELL, cross, partRot, rotate, v3, type Part, type PartKind, type Quat, type Vec } from '@starlight/sim';
import { BARE, PAINT_RGB } from '../gfx/kit';

export type RGB = readonly [number, number, number];
/** One piece of what a machine wears: a model, its place and turn on the body, and its own colour. */
export interface Piece {
  model: string;
  p: Vec;
  q: Quat;
  tint: RGB;
}

/** What has to be known of a part. */
type Block = Pick<Part, 'id' | 'kind' | 'x' | 'y' | 'z' | 'dir' | 'yaw' | 'g' | 'paint'>;
type Cell = readonly [number, number, number];
/** Cells that touch grow together. The others stay models of one piece. */
type Grown = 'wood' | 'wedge' | 'iron' | 'bamboo' | 'brick' | 'foundation' | 'glass';
const GROWN: ReadonlySet<PartKind> = new Set<Grown>(['wood', 'wedge', 'iron', 'bamboo', 'brick', 'foundation', 'glass']);
export const grows = (k: PartKind): boolean => GROWN.has(k);
/** Nothing is seen of what lies behind these. */
const SOLID: ReadonlySet<PartKind> = new Set<PartKind>(['wood', 'brick', 'foundation']);

/** Boards are not all the same: fresh, dark, red and grey with age. */
const TIMBER: readonly RGB[] = [[1, 1, 1], [0.74, 0.72, 0.7], [1.3, 1.24, 1.14], [0.95, 0.84, 0.74], [1.1, 1.02, 0.96], [0.82, 0.86, 0.95], [1.2, 1.06, 0.88], [1.02, 1.02, 1.04]];
const CANES: readonly RGB[] = [[1, 1, 1], [0.86, 0.92, 0.84], [1.05, 1, 0.94], [0.94, 0.88, 0.8]];
const PLAIN: readonly RGB[] = [[1, 1, 1], [0.95, 0.95, 0.96], [1.04, 1.03, 1.02]];

const times = (a: RGB, b: RGB): RGB => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
/** A number of its own for every place, 0..1. */
function dice(x: number, y: number, z: number, k = 0): number {
  let h = Math.imul(x + 911, 374761393) ^ Math.imul(y + 353, 668265263) ^ Math.imul(z + 677, 1274126177) ^ Math.imul(k + 17, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const pick = <T>(list: readonly T[], r: number): T => list[Math.min(list.length - 1, Math.floor(r * list.length))];

const mod = (a: number, n: number): number => ((a % n) + n) % n;
const AXES: readonly Cell[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const vec = (c: Cell): Vec => v3(c[0], c[1], c[2]);
const neg = (c: Cell): Cell => [-c[0], -c[1], -c[2]];
const plus = (a: Cell, b: Cell, k = 1): Cell => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** The turn that takes the axes to these three, which have to stand like a right hand. */
export function basis(x: Vec, y: Vec, z: Vec): Quat {
  const t = x.x + y.y + z.z;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return { w: s / 4, x: (y.z - z.y) / s, y: (z.x - x.z) / s, z: (x.y - y.x) / s };
  }
  if (x.x > y.y && x.x > z.z) {
    const s = Math.sqrt(1 + x.x - y.y - z.z) * 2;
    return { w: (y.z - z.y) / s, x: s / 4, y: (y.x + x.y) / s, z: (z.x + x.z) / s };
  }
  if (y.y > z.z) {
    const s = Math.sqrt(1 + y.y - x.x - z.z) * 2;
    return { w: (z.x - x.z) / s, x: (y.x + x.y) / s, y: s / 4, z: (z.y + y.z) / s };
  }
  const s = Math.sqrt(1 + z.z - x.x - y.y) * 2;
  return { w: (x.y - y.x) / s, x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: s / 4 };
}
const right = (y: Cell, z: Cell): Cell => {
  const c = cross(vec(y), vec(z));
  return [c.x, c.y, c.z];
};

/** The parts of one stiff body, asked by cell. */
class Grid {
  private readonly at = new Map<number, Block>();
  constructor(readonly parts: readonly Block[]) {
    for (const p of parts) this.at.set(Grid.key(p.x, p.y, p.z), p);
  }
  private static key(x: number, y: number, z: number): number {
    return ((x + 2048) * 4096 + y + 2048) * 4096 + z + 2048;
  }
  get(c: Cell): Block | undefined {
    return this.at.get(Grid.key(c[0], c[1], c[2]));
  }
}
const cellOf = (p: Block): Cell => [p.x, p.y, p.z];
/** Paint on timber and brick sinks in: it is not as loud as on iron. */
const faded = (c: RGB): RGB => {
  const grey = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  return [0, 1, 2].map((i) => (c[i] * 0.8 + grey * 0.2) * 0.9) as unknown as RGB;
};
/** What a part without a colour of its own is made of, or its paint. */
const dyeOf = (p: Block): RGB => (!p.paint ? BARE[p.kind] : p.kind === 'iron' || p.kind === 'glass' ? PAINT_RGB[p.paint] : faded(PAINT_RGB[p.paint]));

/** Puts the pieces of one body on its parts. */
class Tailor {
  readonly out = new Map<number, Piece[]>();
  constructor(private readonly grid: Grid) {}

  private lay(own: Block, model: string, p: Vec, q: Quat, tint: RGB): void {
    const list = this.out.get(own.id);
    if (list) list.push({ model, p, q, tint });
    else this.out.set(own.id, [{ model, p, q, tint }]);
  }
  /** `off`: from the middle of the cell `at`. */
  private put(own: Block, model: string, at: Cell, off: Vec, y: Cell, z: Cell, tint: RGB, x: Cell = right(y, z)): void {
    this.lay(own, model, v3(at[0] * CELL + off.x, at[1] * CELL + off.y, at[2] * CELL + off.z), basis(vec(x), vec(y), vec(z)), tint);
  }
  private same(p: Block, d: Cell): boolean {
    return this.grid.get(plus(cellOf(p), d))?.kind === p.kind;
  }
  /** Can this side of a part be seen? */
  private open(p: Block, d: Cell): boolean {
    const n = this.grid.get(plus(cellOf(p), d));
    return !n || !SOLID.has(n.kind);
  }
  /** Rows of cells along `a` for which something holds, all of one colour, cut into lengths there are models of. */
  private runs(list: readonly Block[], a: Cell, max: number, holds: (p: Block) => boolean, f: (first: Block, n: number) => void): void {
    const next = (p: Block, k: number): Block | undefined => {
      const q = this.grid.get(plus(cellOf(p), a, k));
      return q && q.kind === p.kind && q.paint === p.paint && holds(q) ? q : undefined;
    };
    for (const p of list) {
      if (!holds(p) || next(p, -1)) continue;
      let n = 1;
      while (next(p, n)) n++;
      for (let i = 0; i < n; i += max) f(this.grid.get(plus(cellOf(p), a, i))!, Math.min(max, n - i));
    }
  }
  /** Every free edge: `f` gets the first cell, how many it runs along, its axis and the two ways out. */
  private rims(list: readonly Block[], max: number, f: (first: Block, n: number, a: Cell, b: Cell, c: Cell) => void): void {
    for (let i = 0; i < 3; i++)
      for (const s of [1, -1])
        for (const t of [1, -1]) {
          const [b, c] = [plus([0, 0, 0], AXES[(i + 1) % 3], s), plus([0, 0, 0], AXES[(i + 2) % 3], t)];
          this.runs(list, AXES[i], max, (p) => !this.same(p, b) && !this.same(p, c) && (this.open(p, b) || this.open(p, c)), (p, n) => (s * t > 0 ? f(p, n, AXES[i], b, c) : f(p, n, AXES[i], c, b)));
        }
  }
  /** Edges inside a flat wall, where two cells of it lie side by side: the way over to the other one is `b`, out of the wall `c`. */
  private seams(list: readonly Block[], max: number, f: (first: Block, n: number, a: Cell, b: Cell, c: Cell, i: number) => void): void {
    for (let i = 0; i < 3; i++)
      for (const [j, k] of [[(i + 1) % 3, (i + 2) % 3], [(i + 2) % 3, (i + 1) % 3]])
        for (const t of [1, -1]) {
          const [b, c] = [AXES[j], plus([0, 0, 0], AXES[k], t)];
          this.runs(list, AXES[i], max, (p) => this.same(p, b) && !this.same(p, c) && !this.same(p, plus(b, c)) && this.open(p, c), (p, n) => f(p, n, AXES[i], b, c, i));
        }
  }
  /** Corners of a body where three free edges meet. */
  private tips(list: readonly Block[], f: (p: Block, x: Cell, y: Cell, z: Cell) => void): void {
    for (const p of list)
      for (const i of [1, -1])
        for (const j of [1, -1])
          for (const k of [1, -1]) {
            const [x, y, z]: Cell[] = [[i, 0, 0], [0, j, 0], [0, 0, k]];
            if (this.same(p, x) || this.same(p, y) || this.same(p, z)) continue;
            if (i * j * k > 0) f(p, x, y, z);
            else f(p, y, x, z);
          }
  }
  /** Half a cell towards each of these. */
  private static half(...d: Cell[]): Vec {
    const h = CELL / 2;
    return v3(d.reduce((s, c) => s + c[0], 0) * h, d.reduce((s, c) => s + c[1], 0) * h, d.reduce((s, c) => s + c[2], 0) * h);
  }
  /** Middle of a run of n cells, from the middle of its first. */
  private static mid(o: Vec, a: Cell, n: number): Vec {
    const k = ((n - 1) * CELL) / 2;
    return v3(o.x + a[0] * k, o.y + a[1] * k, o.z + a[2] * k);
  }

  /** Boards in a row of `len` cells that begins at `start`, cut so that their ends never lie side by side: they move on by one or two cells from row to row. */
  private static cuts(start: number, len: number, row: number, f: (from: number, n: number) => void): void {
    const shift = mod(row * 2 - Math.floor(row / 4), 3);
    for (let i = 0; i < len; ) {
      const n = Math.min(len <= 3 ? 3 : 3 - mod(start + i + shift, 3), len - i);
      f(i, n);
      i += n;
    }
  }

  wood(list: readonly Block[]): void {
    for (const n of [...AXES, ...AXES.map(neg)]) {
      const flat = n[1] !== 0;
      const seen = new Set<Block>();
      for (const p of list) {
        if (seen.has(p) || !this.open(p, n)) continue;
        // All of one flat wall is boarded the same way.
        const wall = [p];
        seen.add(p);
        const ways = AXES.filter((a) => right(a, n).some((v) => v !== 0));
        for (const q of wall)
          for (const a of ways)
            for (const s of [1, -1]) {
              const r = this.grid.get(plus(cellOf(q), a, s));
              if (r?.kind !== 'wood' || seen.has(r) || !this.open(r, n)) continue;
              seen.add(r);
              wall.push(r);
            }
        const span = (i: number): number => Math.max(...wall.map((q) => cellOf(q)[i])) - Math.min(...wall.map((q) => cellOf(q)[i])) + 1;
        // Boards lie along a floor the longer way, and level on a wall; those of a post stand.
        const level: 0 | 2 = flat ? (span(2) > span(0) ? 2 : 0) : n[0] ? 2 : 0;
        const along = AXES[!flat && span(level) === 1 && span(1) > 1 ? 1 : level];
        const over = right(n, along);
        const up = over[0] + over[1] + over[2] > 0 ? over : neg(over);
        const u = right(up, n);
        for (let k = -1; k <= 1; k++) {
          const course = (q: Block): number => (up[0] * q.x + up[1] * q.y + up[2] * q.z) * 3 + k + 1;
          this.runs(wall, along, 99, (q) => this.open(q, n), (first, len) => {
            const row = course(first);
            const start = along[0] * first.x + along[1] * first.y + along[2] * first.z;
            Tailor.cuts(start, len, row, (i, m) => {
              const q = this.grid.get(plus(cellOf(first), along, i))!;
              const r = dice(start + i, row, n[0] + n[1] * 2 + n[2] * 3 + (n[0] * q.x + n[1] * q.y + n[2] * q.z) * 7);
              const o = Tailor.mid(Tailor.half(n), along, m);
              const side = (k * CELL) / 3;
              const turn = r > 0.5 ? 1 : -1;
              this.put(q, `wood.${dice(row, start + i, 3) > 0.5 ? 'board' : 'plain'}${m}`, cellOf(q), v3(o.x + up[0] * side, o.y + up[1] * side, o.z + up[2] * side), turn > 0 ? up : neg(up), n, times(dyeOf(q), pick(TIMBER, (r * 2) % 1)), turn > 0 ? u : neg(u));
            });
          });
        }
      }
    }
    this.rims(list, 3, (p, n, a, b, c) => this.put(p, `wood.beam${n}`, cellOf(p), Tailor.mid(Tailor.half(b, c), a, n), b, c, times(BARE.wood, pick(TIMBER, dice(p.x, p.y, p.z, a[0] + a[1] * 2 + b[0] * 3 + b[1] * 4 + c[2] * 5)))));
    this.tips(list, (p, x, y, z) => this.put(p, 'wood.corner', cellOf(p), Tailor.half(x, y, z), y, z, [1, 1, 1], x));
  }

  /** Ramps side by side share their boards; only the outer ones show a cheek. */
  ramps(list: readonly Block[]): void {
    const turns = new Map<number, Block[]>();
    for (const p of list) turns.set(p.dir * 4 + p.yaw, [...(turns.get(p.dir * 4 + p.yaw) ?? []), p]);
    for (const row of turns.values()) {
      const [{ dir, yaw }, q] = [row[0], partRot(row[0].dir, row[0].yaw)];
      const own = (v: Vec): Vec => rotate(q, v);
      const cell = (x: number, y: number, z: number): Cell => {
        const v = own(v3(x, y, z));
        return [Math.round(v.x), Math.round(v.y), Math.round(v.z)];
      };
      const same = (p: Block | undefined): boolean => p?.kind === 'wedge' && p.dir === dir && p.yaw === yaw;
      const [x, back, foot] = [cell(1, 0, 0), cell(0, 0, -1), cell(0, -1, 0)];
      const across: Cell = [Math.abs(x[0]), Math.abs(x[1]), Math.abs(x[2])];
      const h = Math.SQRT1_2;
      const [up, out] = [own(v3(0, h, -h)), own(v3(0, h, h))];
      const slope = basis(cross(up, out), up, out);
      this.runs(row, across, 99, same, (first, len) => {
        const start = across[0] * first.x + across[1] * first.y + across[2] * first.z;
        const lay = (r: number, name: (n: number) => string, off: Vec, q: Quat): void =>
          Tailor.cuts(start, len, r, (i, n) => {
            const p = this.grid.get(plus(cellOf(first), across, i))!;
            const o = Tailor.mid(off, across, n);
            this.lay(p, name(n), v3(p.x * CELL + o.x, p.y * CELL + o.y, p.z * CELL + o.z), q, times(dyeOf(p), pick(TIMBER, dice(start + i, r, first.y * 5 + first.z + first.x))));
          });
        for (let r = 0; r < 5; r++) {
          const k = ((r - 2) * Math.SQRT1_2) / 5;
          lay(r, (n) => `wedge.${r % 2 ? 'tread' : 'board'}${n}`, v3(up.x * k, up.y * k, up.z * k), slope);
        }
        for (const [n, v] of [[back, neg(foot)], [foot, back]])
          if (this.open(first, n))
            for (let r = -1; r <= 1; r++) {
              const o = Tailor.half(n);
              const k = (r * CELL) / 3;
              lay(r + 9, (m) => `wood.board${m}`, v3(o.x + v[0] * k, o.y + v[1] * k, o.z + v[2] * k), basis(vec(right(v, n)), vec(v), vec(n)));
            }
      });
      for (const p of row)
        for (const [n, name] of [[x, 'right'], [neg(x), 'left']] as const)
          if (this.open(p, n) && !same(this.grid.get(plus(cellOf(p), n)))) this.put(p, `wedge.${name}`, cellOf(p), Tailor.half(n), neg(foot), n, dyeOf(p));
    }
  }

  /** Inner corners between walls: a strip closes the gap behind their boards. */
  coves(list: readonly Block[]): void {
    for (let i = 0; i < 3; i++)
      for (const s of [1, -1])
        for (const t of [1, -1]) {
          const [y, z] = [plus([0, 0, 0], AXES[(i + 1) % 3], s), plus([0, 0, 0], AXES[(i + 2) % 3], t)];
          const [b, c] = s * t > 0 ? [y, z] : [z, y];
          for (const kind of SOLID) {
            const holds = (p: Block): boolean => SOLID.has(p.kind) && !this.open(p, b) && !this.open(p, c) && this.open(p, plus(b, c)) && this.grid.get(plus(cellOf(p), b))!.kind === kind;
            this.runs(list, AXES[i], 3, holds, (p, n) => this.put(p, `${kind}.cove${n}`, cellOf(p), Tailor.mid(Tailor.half(b, c), AXES[i], n), b, c, BARE[kind]));
          }
        }
  }

  iron(list: readonly Block[]): void {
    const dye = (p: Block, k: number): RGB => times(dyeOf(p), pick(PLAIN, dice(p.x, p.y, p.z, k)));
    for (const p of list)
      for (const n of [...AXES, ...AXES.map(neg)]) {
        if (this.same(p, n) || !this.open(p, n)) continue;
        const v: Cell = n[1] ? [0, 0, 1] : [0, 1, 0];
        const u = right(v, n);
        // Braces lean to and fro from cell to cell, like the lacing of a mast.
        const odd = (p.x + p.y + p.z) & 1;
        this.put(p, 'iron.brace', cellOf(p), Tailor.half(n), odd ? v : neg(u), n, dye(p, 1), odd ? u : v);
      }
    this.rims(list, 3, (p, n, a, b, c) => this.put(p, `iron.angle${n}`, cellOf(p), Tailor.mid(Tailor.half(b, c), a, n), b, c, dye(p, 2)));
    this.seams(list, 3, (p, n, a, b, c, i) => this.put(p, `iron.${i === 1 || (i === 0 && c[1]) ? 'rib' : 'sill'}${n}`, cellOf(p), Tailor.mid(Tailor.half(b, c), a, n), b, c, dye(p, 3)));
    this.tips(list, (p, x, y, z) => this.put(p, 'iron.corner', cellOf(p), Tailor.half(x, y, z), y, z, dye(p, 2), x));
  }

  bamboo(list: readonly Block[]): void {
    const dye = (p: Block, k: number): RGB => times(dyeOf(p), pick(CANES, dice(p.x, p.y, p.z, k)));
    const inset = 0.044;
    const knots = new Map<string, { p: Block; at: Cell; lo: number[]; hi: number[] }>();
    for (const p of list)
      for (let i = 0; i < 8; i++) {
        const corner: Cell = [p.x + (i & 1), p.y + ((i >> 1) & 1), p.z + ((i >> 2) & 1)];
        const key = corner.join();
        const o = knots.get(key) ?? { p, at: corner, lo: [0, 0, 0], hi: [0, 0, 0] };
        // On which sides of this corner there are cells.
        for (let a = 0; a < 3; a++) ((i >> a) & 1 ? o.lo : o.hi)[a] = 1;
        knots.set(key, o);
      }
    for (const { p, at, lo, hi } of knots.values()) {
      const off = at.map((_, a) => (hi[a] - lo[a]) * inset - CELL / 2);
      const turn = pick(TURNS, dice(at[0], at[1], at[2]));
      for (const m of ['bamboo.knot', 'bamboo.tie']) this.put(p, m, at, v3(off[0], off[1], off[2]), ...turn, [1, 1, 1]);
    }
    for (let i = 0; i < 3; i++) {
      const [a, b, c] = [AXES[i], AXES[(i + 1) % 3], AXES[(i + 2) % 3]];
      for (const s of [1, -1])
        for (const t of [1, -1]) {
          const [bb, cc] = [plus([0, 0, 0], b, s), plus([0, 0, 0], c, t)];
          // Up to four cells share an edge; the lowest of them draws the pole, in the middle of all.
          const kind = (p: Block): number => {
            const [m, n, o] = [this.same(p, bb), this.same(p, cc), this.same(p, plus(bb, cc))];
            if (!m && !n) return 4;
            if ((m && s < 0) || (n && t < 0) || (o && 2 * s + t < 0)) return 0;
            // Inside a thick block only the posts are left.
            if (m && n && o) return i === 1 ? 3 : 0;
            return m && !n && !o ? 2 : n && !m && !o ? 1 : 3;
          };
          for (const k of [1, 2, 3, 4])
            this.runs(list, a, 4, (p) => kind(p) === k, (p, n) => {
              const o = Tailor.mid(Tailor.half(bb, cc), a, n);
              const [x, y] = [k === 2 || k === 3 ? 0 : -inset * s, k === 1 || k === 3 ? 0 : -inset * t];
              const flip = dice(p.x, p.y, p.z, i + s * 3 + t * 5) > 0.5;
              this.put(p, `bamboo.${flip ? 'pole' : 'cane'}${n}`, cellOf(p), v3(o.x + b[0] * x + c[0] * y, o.y + b[1] * x + c[1] * y, o.z + b[2] * x + c[2] * y), b, c, dye(p, i * 4 + s + t * 2));
            });
        }
    }
  }

  glass(list: readonly Block[]): void {
    this.rims(list, 3, (p, n, a, b, c) => this.put(p, `glass.sash${n}`, cellOf(p), Tailor.mid(Tailor.half(b, c), a, n), b, c, dyeOf(p)));
    this.seams(list, 3, (p, n, a, b, c, i) => this.put(p, `glass.${i === 1 || (i === 0 && c[1]) ? 'bar' : 'sill'}${n}`, cellOf(p), Tailor.mid(Tailor.half(b, c), a, n), b, c, dyeOf(p)));
    this.tips(list, (p, x, y, z) => this.put(p, 'glass.corner', cellOf(p), Tailor.half(x, y, z), y, z, dyeOf(p), x));
    for (const p of list) for (const n of [...AXES, ...AXES.map(neg)]) if (!this.same(p, n) && this.open(p, n)) this.put(p, 'glass.pane', cellOf(p), Tailor.half(n), n[1] ? [0, 0, 1] : [0, 1, 0], n, [1, 1, 1]);
  }

  /** Bricks and hewn stone: a panel on each side that is seen. */
  masonry(list: readonly Block[], kind: 'brick' | 'foundation'): void {
    for (const p of list)
      for (const n of [...AXES, ...AXES.map(neg)]) {
        if (!this.open(p, n)) continue;
        const r = dice(p.x + n[0], p.y + n[1], p.z + n[2], kind.length);
        const tint = times(kind === 'brick' ? dyeOf(p) : BARE[kind], pick(PLAIN, (r * 7) % 1));
        if (n[1]) {
          const way = pick([[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]] as Cell[], kind === 'brick' ? 0 : r);
          this.put(p, `${kind}.top${Math.floor(((r * 13) % 1) * (kind === 'brick' ? 2 : 3))}`, cellOf(p), Tailor.half(n), way, n, tint);
        } else if (kind === 'brick') {
          // Courses go on around the corner: what is a half here is a whole there.
          this.put(p, `brick.wall${((p.y + (n[0] ? 1 : 0)) & 1) + 2 * Math.floor(r * 2)}`, cellOf(p), Tailor.half(n), [0, 1, 0], n, tint);
        } else this.put(p, `foundation.wall${Math.floor(r * 3)}`, cellOf(p), Tailor.half(n), [0, 1, 0], n, tint);
      }
  }
}
const TURNS: readonly [Cell, Cell][] = [[[0, 1, 0], [0, 0, 1]], [[0, 1, 0], [1, 0, 0]], [[0, -1, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0]], [[0, 1, 0], [0, 0, -1]], [[0, 0, 1], [0, 1, 0]]];

/** Clothes walls, decks and frames: boards that run on from cell to cell, beams along the free edges, poles that are shared.
 *  Parts in `out` are left alone: they are drawn as single cells for now. */
export function dress(parts: readonly Block[], out: ReadonlySet<number> | ReadonlyMap<number, unknown> = new Set()): Map<number, Piece[]> {
  const bodies = new Map<number, Block[]>();
  for (const p of parts) {
    if (out.has(p.id)) continue;
    const list = bodies.get(p.g);
    if (list) list.push(p);
    else bodies.set(p.g, [p]);
  }
  const all = new Map<number, Piece[]>();
  for (const list of bodies.values()) {
    const t = new Tailor(new Grid(list));
    const of = (k: Grown): Block[] => list.filter((p) => p.kind === k);
    t.wood(of('wood'));
    t.ramps(of('wedge'));
    t.coves(list);
    t.iron(of('iron'));
    t.bamboo(of('bamboo'));
    t.glass(of('glass'));
    t.masonry(of('brick'), 'brick');
    t.masonry(of('foundation'), 'foundation');
    for (const [id, pieces] of t.out) all.set(id, pieces);
  }
  return all;
}
