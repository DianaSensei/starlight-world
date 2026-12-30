import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Material } from '@babylonjs/core/Materials/material';
import { PAINTS, type Quat, type Vec } from '@starlight/sim';
import { tellTraits, traitsOf } from './material';
import { LOW, type Sight } from './sight';
import { Levels } from './thinner';

/** Where a piece that moves lies while nothing does: place and turn on the thing it belongs to, and how much it is drawn out along its own Y. */
export interface Rest {
  p: Vec;
  q: Quat;
  long: number;
}
export interface Model {
  name: string;
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
  surf: Float32Array;
  idx: Uint16Array | Uint32Array;
  size: number;
  /** Farthest point from the origin. */
  reach?: number;
  /** For pieces that move, one for each copy on the same thing. */
  rest?: readonly Rest[];
}

/** Its triangles have shrunk to a pixel or two from here on, m. */
export const finest = (m: Model, wide = m.reach ?? m.size): number => (1500 * wide) / Math.sqrt(m.idx.length / 3);
/** From how far away on the light model of a thing stands for the fine one `m`, metres; tools/art/build.py makes it for eyes there (`SECOND_AT`). The larger it is, the farther, unless it is finer than anybody sees by then. */
export const lightFrom = (m: Model): number => Math.min(44, Math.max(17, (m.reach ?? m.size) * 8.5), Math.max(8, finest(m)));

export const hex = (h: string): [number, number, number] => [0, 2, 4].map((i) => Math.pow(parseInt(h.slice(1 + i, 3 + i), 16) / 255, 2.2)) as [number, number, number];
export const PAINT_RGB = PAINTS.map(hex);
/** Bare timber, iron, cane and brick. */
export const BARE: Readonly<Record<string, readonly [number, number, number]>> = { wood: hex('#b9814f'), wedge: hex('#b9814f'), iron: hex('#9aa5b4'), bamboo: hex('#d9bd62'), brick: hex('#c9654b'), foundation: [1, 1, 1], glass: [1, 1, 1], c_pho: hex('#c8322c'), c_cream: hex('#3da5ff') };

/** What weather does to a model: 0 snow settles on it, 1 it moves and shakes snow off, 2 it loses its leaves in autumn, 3 nothing, 4 it withers like grass, 5 it keeps its leaves all year and only turns gold in places, 6 a pine that is always under snow. */
export type Bare = 0 | 1 | 2 | 3 | 4 | 5 | 6;
const LEAFY = new Set(['p_bush', 'p_bush2', 'p_green', 'p_green2', 'n_wood', 'n_latex']);
export const bareOf = (name: string): Bare => (LEAFY.has(name.replace('.far', '')) ? 2 : name === 'p_grass' ? 4 : name.startsWith('p_pine') ? 6 : /^(t_banyan|p_hibis|p_taro)/.test(name) ? 5 : /^(fx_|b_|h_|r_|w_|d_wares|d_cart|d_wear|d_lion|d_luck|d_ridge|t_lantern|t_shade|t_mat|t_curb|t_tug|t_kite|t_whirl$)/.test(name) ? 3 : /^(c_|a_|t_cream)/.test(name) ? 1 : 0);
/** Stands outside for years: dirt along its foot, streaks below its edges, moss on its stones. Not what lies on a box of ice cream, or folded paper. */
export const OLD = /^(t_(?!cream|whirl$)|d_(home|gate|news))/;
const GATE = /^[td]_gate/;

export interface Held {
  p: Vec;
  q: Quat;
  sx: number;
  sy: number;
  sz: number;
  paint: number;
  lit: number;
}

/** Two models behind each other in the same buffers, so that one list of copies can be drawn as either of them. */
const join = (a: Model, b: Model): Model => {
  const both = (k: 'pos' | 'nor' | 'col' | 'surf'): Float32Array => {
    const r = new Float32Array(a[k].length + b[k].length);
    r.set(a[k]);
    r.set(b[k], a[k].length);
    return r;
  };
  const n = a.pos.length / 3;
  const idx = new (n + b.pos.length / 3 > 65535 ? Uint32Array : Uint16Array)(a.idx.length + b.idx.length);
  idx.set(a.idx);
  for (let i = 0; i < b.idx.length; i++) idx[a.idx.length + i] = b.idx[i] + n;
  return { ...a, pos: both('pos'), nor: both('nor'), col: both('col'), surf: both('surf'), idx };
};

/** Two entries of a list, `w` numbers each, change places. */
function trade(a: Float32Array, w: number, i: number, j: number): void {
  for (let k = 0; k < w; k++) {
    const v = a[i * w + k];
    a[i * w + k] = a[j * w + k];
    a[j * w + k] = v;
  }
}
/** What the card has of a list. Most things stand still, and what it has already need not be sent again. */
export class Sent {
  private was = new Float32Array(0);
  private n = 0;
  /** All of a list has gone there. */
  all(a: Float32Array): void {
    this.was = a.slice();
    this.n = a.length;
  }
  /** Whether the first `n` numbers are not the ones the card has. They are counted as sent then. */
  lacks(a: Float32Array, n: number): boolean {
    if (this.was.length < a.length) {
      const longer = new Float32Array(a.length);
      longer.set(this.was);
      this.was = longer;
    }
    const { was } = this;
    let i = 0;
    const known = Math.min(n, this.n);
    while (i < known && was[i] === a[i]) i++;
    if (i === n) return false;
    was.set(a.subarray(i, n), i);
    this.n = Math.max(this.n, n);
    return true;
  }
}
/** Many copies of one model drawn in a single call. Refilled each frame, or once for scenery. */
export class Batch {
  readonly mesh: Mesh;
  private mat = new Float32Array(16 * 16);
  private paint = new Float32Array(16 * 4);
  private fx = new Float32Array(16 * 4);
  private band = new Uint8Array(16);
  /** Copies whose shadow falls into the first shadow map, into the first two, into any. They come first in the lists. */
  private readonly upTo = [0, 0, 0];
  private n = 0;
  private cap = 16;
  private bound = 0;
  private readonly sent = { mat: new Sent(), paint: new Sent(), fx: new Sent() };
  private readonly reach: number;
  private sight: Sight | null = null;
  private cast = false;
  private far = 1e9;
  private from = 0;
  /** How large the fine model of the same thing is, which all its models are told apart by. */
  private wide = 0;
  /** Scenery: all copies are remembered, and those in view are picked when the view changes. */
  private held: Held[] | null = null;
  private sorting = false;
  private seen = -1;
  /** What `Bare` this model is; `over` stands in for it for the time being, since machines that drive about shake snow off, and for the number of a copy that moves. */
  private readonly bare: Bare;
  private readonly old: boolean;
  over: { bare?: Bare; seed?: number; tint?: readonly [number, number, number] } = {};
  /** Colour of copies nobody has painted, for models that take their whole colour from each copy. */
  private readonly plain: readonly number[];
  /** Scenery that makes itself small for an eye nearer than this, m, so that a bush never fills the picture. */
  shy = 0;
  /** It gives way as a pole does: thinner and thinner, as high as before. */
  slim = false;
  private wary = false;
  /** The model itself, with fewer triangles the farther away the nearest copy is. */
  private readonly levels: Levels;
  /** The light model that casts its shadows: nobody can tell them apart, and a crowd costs a third fewer triangles. */
  private readonly dark: SubMesh[] | null = null;
  /** The nearest copy, m, as if it had the size of the model. */
  private near = 1e9;

  constructor(scene: Scene, model: Model, material: Material, shadows: boolean, light?: Model) {
    this.reach = model.reach ?? 1;
    this.bare = bareOf(model.name);
    this.old = OLD.test(model.name);
    this.plain = BARE[model.name.replaceAll('.far', '')] ?? PAINT_RGB[0];
    const m = (this.mesh = new Mesh(model.name, scene));
    const e = scene.getEngine();
    const all = light ? join(model, light) : model;
    m.setVerticesData(VertexBuffer.PositionKind, all.pos);
    m.setVerticesData(VertexBuffer.NormalKind, all.nor);
    m.setVerticesBuffer(new VertexBuffer(e, all.col, 'kCol', false, false, 3));
    m.setVerticesBuffer(new VertexBuffer(e, all.surf, 'kSurf', false, false, 4));
    m.setIndices(all.idx);
    const traits = traitsOf(all.surf, this.bare === 4);
    if (GATE.test(model.name)) traits.add('KITGATE');
    tellTraits(m, traits);
    if (light) {
      const [n, k] = [model.pos.length / 3, model.idx.length];
      m.releaseSubMeshes();
      this.levels = new Levels(m, model, [new SubMesh(0, 0, n, 0, k, m)]);
      this.dark = [new SubMesh(0, n, light.pos.length / 3, k, light.idx.length, m)];
      this.whole();
    } else this.levels = new Levels(m, model, m.subMeshes);
    m.material = material;
    m.alwaysSelectAsActiveMesh = true;
    m.isPickable = false;
    m.receiveShadows = shadows;
    m.doNotSyncBoundingInfo = true;
    m.setEnabled(false);
  }
  /** Leaves out copies that `sight` does not see, or that are over `far` metres away or no farther than `from`, both from the rim of the fine model, which reaches `wide` metres. */
  within(sight: Sight, cast: boolean, still = false, far = 1e9, from = 0, wide = this.reach): this {
    this.sight = sight;
    this.cast = cast;
    if (cast) sight.casters.set(this.mesh, this);
    this.far = far;
    this.from = from;
    this.wide = wide;
    if (still) this.held = [];
    return this;
  }
  begin(): void {
    this.n = 0;
    this.near = 1e9;
    if (this.held && !this.sorting) this.held.length = 0;
  }
  /** One more copy of scenery, in an object that the caller keeps and fills anew: where thousands change place at every few steps, new ones would be a heap of rubbish. */
  hold(h: Held): void {
    this.held!.push(h);
  }
  /** Picks the copies of scenery that are in view now. */
  sort(): void {
    const { held, sight, wary } = this;
    if (!held || !sight) return;
    if (this.shy) this.wary = held.some((h) => sight.near(h.p, this.shy, this.slim));
    // While the eye is close to one of these the picture changes with every step of it.
    if (this.seen === sight.turn && !wary && !this.wary) return this.fit();
    this.seen = sight.turn;
    this.sorting = true;
    this.begin();
    for (const h of held) this.add(h.p, h.q, h.sx, h.sy, h.sz, h.paint, h.lit);
    this.end();
    this.sorting = false;
  }
  /** Brings copies with near shadows to the front, so that each shadow map can stop early. */
  private order(): void {
    let to = 0;
    for (let b = 0; b < this.upTo.length; b++) {
      for (let i = to; i < this.n; i++) if (this.band[i] === b) this.swap(i, to++);
      this.upTo[b] = to;
    }
  }
  private swap(i: number, j: number): void {
    if (i === j) return;
    this.band[i] = this.band[j];
    trade(this.mat, 16, i, j);
    trade(this.paint, 4, i, j);
    trade(this.fx, 4, i, j);
  }
  /** Draws only what matters to one shadow map; false when that is nothing. */
  shade(map: number): boolean {
    const n = this.upTo[map];
    if (n) this.mesh.thinInstanceCount = n;
    const { dark, levels } = this;
    if (dark && dark[0].indexCount < levels.now[0].indexCount) this.mesh.subMeshes = dark;
    return n > 0;
  }
  /** Back to all copies of the model itself, once all shadow maps are drawn. */
  whole(): void {
    if (this.n) this.mesh.thinInstanceCount = this.n;
    this.mesh.subMeshes = this.levels.now;
  }
  /** As many triangles as the nearest copy needs. */
  private fit(): void {
    const { sight } = this;
    if (this.n && sight?.thinner && this.levels.fit(sight.thinner, Math.max(0, this.near) * sight.dot)) this.mesh.subMeshes = this.levels.now;
  }
  /** Every copy of scenery, in view or not. */
  get copies(): readonly Readonly<Held>[] {
    return this.held ?? [];
  }
  get count(): number {
    return this.n;
  }
  /** Where the copies drawn now are, how large, which way they face, and where their top points. */
  spots(): (Vec & { k: number; yaw: number; up: Vec })[] {
    const m = this.mat;
    return Array.from({ length: this.n }, (_, i) => {
      const o = i * 16;
      const k = Math.hypot(m[o], m[o + 1], m[o + 2]);
      return { x: m[o + 12], y: m[o + 13], z: m[o + 14], k, yaw: Math.atan2(m[o + 8], m[o + 10]), up: { x: m[o + 4] / k, y: m[o + 5] / k, z: m[o + 6] / k } };
    });
  }
  private grow(): void {
    this.cap *= 2;
    const g = (a: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> => {
      const b = new Float32Array(a.length * 2);
      b.set(a);
      return b;
    };
    this.mat = g(this.mat);
    this.paint = g(this.paint);
    this.fx = g(this.fx);
    const band = new Uint8Array(this.cap);
    band.set(this.band);
    this.band = band;
  }
  /** `lit` scales the glow, `heat` tints by load (0..1), `flash` whitens, or below zero lights the edges of what is chosen. */
  add(p: Vec, q: Quat, sx = 1, sy = sx, sz = sx, paint = 0, lit = 1, heat = 0, flash = 0): void {
    if (this.held && !this.sorting) return void this.held.push({ p, q, sx, sy, sz, paint, lit });
    // What moves may fly, and has a shadow all the same.
    const high = this.held ? LOW : Math.max(LOW, p.y);
    const size = Math.max(sx, sy, sz);
    if (this.sight && (!this.sight.level(p, this.wide * size, this.from, this.far, this.held !== null) || !this.sight.sees(p, this.reach * size, this.cast, high))) return;
    if (this.wary && this.sight) {
      const k = this.sight.near(p, this.shy, this.slim) ? this.sight.room(p, this.shy, this.slim) : 1;
      if (k < 0.05) return;
      sx *= k;
      if (!this.slim) sy *= k;
      sz *= k;
    }
    if (this.n >= this.cap) this.grow();
    const o = this.n * 16;
    const m = this.mat;
    const { x, y, z, w } = q;
    m[o] = (1 - 2 * (y * y + z * z)) * sx;
    m[o + 1] = 2 * (x * y + w * z) * sx;
    m[o + 2] = 2 * (x * z - w * y) * sx;
    m[o + 3] = 0;
    m[o + 4] = 2 * (x * y - w * z) * sy;
    m[o + 5] = (1 - 2 * (x * x + z * z)) * sy;
    m[o + 6] = 2 * (y * z + w * x) * sy;
    m[o + 7] = 0;
    m[o + 8] = 2 * (x * z + w * y) * sz;
    m[o + 9] = 2 * (y * z - w * x) * sz;
    m[o + 10] = (1 - 2 * (x * x + y * y)) * sz;
    m[o + 11] = 0;
    m[o + 12] = p.x;
    m[o + 13] = p.y;
    m[o + 14] = p.z;
    m[o + 15] = 1;
    const c = this.over.tint ?? (paint ? (PAINT_RGB[paint] ?? this.plain) : this.plain);
    const k = this.n * 4;
    this.paint[k] = c[0];
    this.paint[k + 1] = c[1];
    this.paint[k + 2] = c[2];
    this.paint[k + 3] = lit;
    this.fx[k] = heat;
    this.fx[k + 1] = flash;
    this.fx[k + 2] = this.over.bare ?? this.bare;
    // A number of its own for every copy, from where it stands unless it is told; past 1 for what weather has worn for years.
    this.fx[k + 3] = (this.over.seed ?? Math.abs((p.x * 0.731 + p.z * 0.417) % 1)) * 0.999 + (this.old ? 1 : 0);
    if (this.cast) this.band[this.n] = this.sight!.band(p, this.reach * size, high);
    if (this.sight) this.near = Math.min(this.near, this.sight.off(p, this.held !== null) / size - this.reach);
    this.n++;
  }
  /** Its shader is made ready now, before the first copy is there. */
  ready(): void {
    this.bind();
  }
  /** New lists on the card, as long as the ones here. */
  private bind(): void {
    const { mesh, sent } = this;
    this.bound = this.cap;
    mesh.thinInstanceSetBuffer('matrix', this.mat, 16, false);
    mesh.thinInstanceSetBuffer('iPaint', this.paint, 4, false);
    mesh.thinInstanceSetBuffer('iFx', this.fx, 4, false);
    sent.mat.all(this.mat);
    sent.paint.all(this.paint);
    sent.fx.all(this.fx);
  }
  end(): void {
    if (this.held && !this.sorting) return void (this.seen = -1);
    const m = this.mesh;
    m.setEnabled(this.n > 0);
    if (this.cast) this.order();
    if (!this.n) return;
    const { n, sent } = this;
    // Set before the update: the engine only sends as many copies as it believes there are.
    if (this.bound === this.cap) {
      m.thinInstanceCount = n;
      if (sent.mat.lacks(this.mat, n * 16)) m.thinInstanceBufferUpdated('matrix');
      if (sent.paint.lacks(this.paint, n * 4)) m.getVertexBuffer('iPaint')!.updateDirectly(this.paint.subarray(0, n * 4), 0);
      if (sent.fx.lacks(this.fx, n * 4)) m.getVertexBuffer('iFx')!.updateDirectly(this.fx.subarray(0, n * 4), 0);
    } else {
      this.bind();
      m.thinInstanceCount = n;
    }
    this.fit();
  }
}
