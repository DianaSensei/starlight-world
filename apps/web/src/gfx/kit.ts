import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Material } from '@babylonjs/core/Materials/material';
import { PAINTS, type Quat, type Vec } from '@starlight/sim';
import type { Sight } from './sight';

interface Head {
  n: string;
  s: number;
  v: number;
  i: number;
  o: number;
}
export interface Model {
  name: string;
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
  surf: Float32Array;
  idx: Uint16Array;
  size: number;
  /** Farthest point from the origin. */
  reach?: number;
}

/** Reads the compact mesh file written by tools/art. */
export function readKit(buf: ArrayBuffer): Map<string, Model> {
  const len = new DataView(buf).getUint32(0, true);
  const heads = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Head[];
  const start = 4 + len;
  const out = new Map<string, Model>();
  for (const h of heads) {
    let o = start + h.o;
    const p = new Int16Array(buf.slice(o, o + h.v * 6));
    o += h.v * 6;
    const n = new Int8Array(buf, o, h.v * 3);
    o += h.v * 3;
    const c = new Uint8Array(buf, o, h.v * 3);
    o += h.v * 3;
    const s = new Uint8Array(buf, o, h.v * 4);
    o += h.v * 4;
    o += (o - start) % 2;
    const pos = Float32Array.from(p, (x) => (x / 32767) * h.s);
    let far = 0;
    for (let i = 0; i < pos.length; i += 3) far = Math.max(far, pos[i] ** 2 + pos[i + 1] ** 2 + pos[i + 2] ** 2);
    const idx = new Uint16Array(buf.slice(o, o + h.i * 2));
    // Front faces run the other way round in a right-handed scene.
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    out.set(h.n, { name: h.n, pos, nor: Float32Array.from(n, (x) => x / 127), col: Float32Array.from(c, (x) => Math.pow(x / 255, 2.2)), surf: Float32Array.from(s, (x) => x / 255), idx, size: h.s, reach: Math.sqrt(far) });
  }
  return out;
}

const hex = (h: string): [number, number, number] => [0, 2, 4].map((i) => Math.pow(parseInt(h.slice(1 + i, 3 + i), 16) / 255, 2.2)) as [number, number, number];
export const PAINT_RGB = PAINTS.map(hex);

/** What weather does to a model: 0 snow settles on it, 1 it moves and shakes snow off, 2 it loses its leaves in autumn, 3 nothing, 4 it withers like grass, 5 it keeps its leaves all year and only turns gold in places. */
export type Bare = 0 | 1 | 2 | 3 | 4 | 5;
const LEAFY = new Set(['p_bush', 'p_bush2', 'p_green', 'p_green2', 'n_wood', 'n_latex']);
export const bareOf = (name: string): Bare => (LEAFY.has(name) ? 2 : name === 'p_grass' ? 4 : name === 't_banyan' ? 5 : /^(fx_|b_|h_|r_|w_|t_lantern|t_shade|t_mat|t_curb)/.test(name) ? 3 : /^(c_|a_)/.test(name) ? 1 : 0);

interface Held {
  p: Vec;
  q: Quat;
  sx: number;
  sy: number;
  sz: number;
  paint: number;
  lit: number;
}

/** Many copies of one model drawn in a single call. Refilled each frame, or once for scenery. */
export class Batch {
  readonly mesh: Mesh;
  private mat = new Float32Array(16 * 16);
  private paint = new Float32Array(16 * 4);
  private fx = new Float32Array(16 * 4);
  private band = new Uint8Array(16);
  /** Copies whose shadow falls into the first shadow map, and into the first two. They come first in the lists. */
  private readonly upTo = [0, 0];
  private n = 0;
  private cap = 16;
  private bound = 0;
  private sent = 0;
  private readonly reach: number;
  private sight: Sight | null = null;
  private cast = false;
  private far = 1e9;
  private from = 0;
  /** Scenery: all copies are remembered, and those in view are picked when the view changes. */
  private held: Held[] | null = null;
  private sorting = false;
  private seen = -1;
  /** What `Bare` this model is, and a stand-in for the time being: machines that drive about shake snow off. */
  private readonly bare: Bare;
  over: { bare?: Bare } = {};

  constructor(scene: Scene, model: Model, material: Material, shadows: boolean) {
    this.reach = model.reach ?? 1;
    this.bare = bareOf(model.name);
    const m = (this.mesh = new Mesh(model.name, scene));
    const e = scene.getEngine();
    m.setVerticesData(VertexBuffer.PositionKind, model.pos);
    m.setVerticesData(VertexBuffer.NormalKind, model.nor);
    m.setVerticesBuffer(new VertexBuffer(e, model.col, 'kCol', false, false, 3));
    m.setVerticesBuffer(new VertexBuffer(e, model.surf, 'kSurf', false, false, 4));
    m.setIndices(model.idx);
    m.material = material;
    m.alwaysSelectAsActiveMesh = true;
    m.isPickable = false;
    m.receiveShadows = shadows;
    m.doNotSyncBoundingInfo = true;
    m.setEnabled(false);
  }
  /** Leaves out copies that `sight` does not see, or that are over `far` metres away or nearer than `from`. */
  within(sight: Sight, cast: boolean, still = false, far = 1e9, from = 0): this {
    this.sight = sight;
    this.cast = cast;
    if (cast) sight.casters.set(this.mesh, this);
    this.far = far;
    this.from = from;
    if (still) this.held = [];
    return this;
  }
  begin(): void {
    this.n = 0;
    if (this.held && !this.sorting) this.held.length = 0;
  }
  /** Picks the copies of scenery that are in view now. */
  sort(): void {
    const { held, sight } = this;
    if (!held || !sight || this.seen === sight.turn) return;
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
    for (let b = 0; b < 2; b++) {
      for (let i = to; i < this.n; i++) if (this.band[i] === b) this.swap(i, to++);
      this.upTo[b] = to;
    }
  }
  private swap(i: number, j: number): void {
    if (i === j) return;
    this.band[i] = this.band[j];
    for (const [a, w] of [[this.mat, 16], [this.paint, 4], [this.fx, 4]] as const)
      for (let k = 0; k < w; k++) {
        const v = a[i * w + k];
        a[i * w + k] = a[j * w + k];
        a[j * w + k] = v;
      }
  }
  /** Draws only what matters to one shadow map; false when that is nothing. The last map puts all copies back. */
  shade(map: number, last: boolean): boolean {
    const n = last ? this.n : this.upTo[map];
    if (n) this.mesh.thinInstanceCount = n;
    return n > 0;
  }
  /** Every copy of scenery, in view or not. */
  get copies(): readonly Readonly<Held>[] {
    return this.held ?? [];
  }
  get count(): number {
    return this.n;
  }
  /** Where the copies drawn now are, and how large. */
  spots(): (Vec & { k: number })[] {
    const m = this.mat;
    return Array.from({ length: this.n }, (_, i) => ({ x: m[i * 16 + 12], y: m[i * 16 + 13], z: m[i * 16 + 14], k: Math.hypot(m[i * 16], m[i * 16 + 1], m[i * 16 + 2]) }));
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
    if (this.sight && !this.sight.sees(p, this.reach * Math.max(sx, sy, sz), this.cast, this.far)) return;
    if (this.from && this.sight?.near(p, this.from)) return;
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
    const c = PAINT_RGB[paint] ?? PAINT_RGB[0];
    const k = this.n * 4;
    this.paint[k] = c[0];
    this.paint[k + 1] = c[1];
    this.paint[k + 2] = c[2];
    this.paint[k + 3] = lit;
    this.fx[k] = heat;
    this.fx[k + 1] = flash;
    this.fx[k + 2] = this.over.bare ?? this.bare;
    // A number of its own for every copy, from where it stands.
    this.fx[k + 3] = Math.abs((p.x * 0.731 + p.z * 0.417) % 1);
    if (this.cast) this.band[this.n] = this.sight!.band(p, this.reach * Math.max(sx, sy, sz));
    this.n++;
  }
  end(): void {
    if (this.held && !this.sorting) return void (this.seen = -1);
    const m = this.mesh;
    m.setEnabled(this.n > 0);
    if (this.cast) this.order();
    if (!this.n) return;
    if (this.bound !== this.cap) {
      this.bound = this.cap;
      m.thinInstanceSetBuffer('matrix', this.mat, 16, false);
      m.thinInstanceSetBuffer('iPaint', this.paint, 4, false);
      m.thinInstanceSetBuffer('iFx', this.fx, 4, false);
    }
    // Set before the update: the engine only sends as many copies as it believes there are.
    m.thinInstanceCount = this.n;
    if (this.sent === this.cap) for (const k of ['matrix', 'iPaint', 'iFx']) m.thinInstanceBufferUpdated(k);
    this.sent = this.cap;
  }
}
