import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { noise2, qYaw, SKY, v3, type Quat, type Vec } from '@starlight/sim';
import { partsFor, tellParts } from './parts';

/** What hangs from the island in the sky: big pieces of its rock, ferns in the joints, and vines that make curtains. */
export type HangKind = 'moss' | 'bare' | 'fern' | 'vine';

/** A mountain upside down that hangs from `y`: where, how wide and how deep, and how many sides. */
interface Spire {
  x: number;
  y: number;
  z: number;
  r: number;
  deep: number;
  seg: number;
  seed: number;
}
const BODY: Spire = { x: 0, y: -0.7, z: 0, r: SKY.r * 0.985, deep: 22, seg: 72, seed: 1 };
/** Smaller ones around the big one: which way, how far out, width, depth. */
const PEAKS: readonly Spire[] = [
  [0.5, 9.5, 5.6, 12.5],
  [1.45, 12.2, 4.4, 8.6],
  [2.3, 8.6, 6.2, 14.6],
  [3.3, 12.6, 4.6, 9.4],
  [4.1, 9.8, 5.2, 13.2],
  [5.0, 12.4, 4.3, 7.8],
  [5.75, 8.4, 5.4, 11.4],
].map(([a, out, r, deep], i) => ({ x: Math.cos(a) * out, y: -3.4, z: Math.sin(a) * out, r, deep, seg: 20, seed: 11 + i * 7 }));

/** Beds of rock, one under the other: how far down each begins, as a share of the whole, thin ones among thick ones. */
function beds(s: Spire): number[] {
  const out = [0];
  for (let i = 0; out[i] < 1; i++) out.push(out[i] + ((1.05 + 1.6 * (0.5 + 0.5 * noise2(i * 3.1, s.seed, 5))) * (1 - 0.35 * out[i])) / s.deep);
  out[out.length - 1] = 1;
  return out;
}
/** How wide a spire still is at a depth of 0..1. */
const wide = (t: number): number => (1 - t) ** 0.9 * (1 - 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.2)));
/** How far out the rock stands on one side, metres: buttresses and gullies that go all the way down, and blocks that stand out of a single bed. Under the lawn it keeps to the round of that. */
function reach(s: Spire, a: number, t: number, bed: number): number {
  const [c, d] = [Math.cos(a), Math.sin(a)];
  const rib = 1 - Math.abs(noise2(c * 2.6 + s.seed, d * 2.6 + t * 0.9, 21)) * 2;
  const k = s.r * 0.36;
  const block = Math.round(noise2(c * k + bed * 9.7, d * k + s.seed, 33) * 3) / 3;
  const out = 0.12 * rib + 0.09 * block + 0.06 * noise2(c * k * 2.3 + bed, d * k * 2.3, 41);
  return s.r * wide(t) * (1 + out * Math.min(1, s === BODY ? t * 6 : 1));
}
/** The beds are bent, and broken along a few lines, where one side has slipped down against the other. */
function slip(s: Spire, a: number, t: number): number {
  const [c, d] = [Math.cos(a), Math.sin(a)];
  const fold = 1.5 * noise2(c * 1.5 + s.seed * 1.7, d * 1.5, 61);
  const fault = Math.round(noise2(c * s.r * 0.17 + s.seed, d * s.r * 0.17 + 9, 71) * 4) * 0.42;
  return (fold + fault + 0.25 * noise2(c * s.r * 0.5, d * s.r * 0.5 + t * 6, 81)) * Math.min(1, t * 5);
}

class Shape {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly idx: number[] = [];
  /** A band between rings of points that run outwards on top and then down. Its corners are its own, so that it meets its neighbours in an edge. */
  band(rows: Vec[][], kind: 'top' | 'side' | 'under' = 'side'): void {
    const [first, seg] = [this.pos.length / 3, rows[0].length];
    const [pos, idx, nor]: number[][] = [[], [], []];
    for (const row of rows) for (const p of row) pos.push(p.x, p.y, p.z);
    for (let k = 0; k < rows.length - 1; k++)
      for (let i = 0; i < seg; i++) {
        const [a, b] = [k * seg + i, k * seg + ((i + 1) % seg)];
        idx.push(a, b, a + seg, b, b + seg, a + seg);
      }
    VertexData.ComputeNormals(pos, idx, nor, { useRightHandedSystem: true });
    this.pos.push(...pos);
    if (kind === 'top') for (let i = 0; i < nor.length; i++) nor[i] = i % 3 === 1 ? 1 : 0;
    // What looks down is lit from below, by the sea: it takes half of its light from the side.
    if (kind === 'under')
      for (let i = 0; i < nor.length; i += 3) {
        const [x, z] = [pos[i] - SKY.x, pos[i + 2] - SKY.z];
        const [r, y] = [Math.hypot(x, z) || 1, nor[i + 1] * 0.5];
        const l = Math.hypot(1, y);
        [nor[i], nor[i + 1], nor[i + 2]] = [x / r / l, y / l, z / r / l];
      }
    this.nor.push(...nor);
    // Front faces run the other way round in a right-handed scene.
    for (let i = 0; i < idx.length; i += 3) this.idx.push(idx[i + 1] + first, idx[i] + first, idx[i + 2] + first);
  }
}

function spire(shape: Shape, s: Spire): void {
  const at = beds(s);
  /** Once round at a depth, `k` times as far out as the rock of bed `bed` is where it is thickest, at the depth `mid`. */
  const ring = (k: number, mid: number, t: number, bed: number, rough = 0): Vec[] =>
    Array.from({ length: s.seg }, (_, i) => {
      const a = (i / s.seg) * Math.PI * 2;
      const q = reach(s, a, mid, bed) * k * (1 + rough * noise2(Math.cos(a) * 9 + bed * 3, Math.sin(a) * 9 + rough * 50, 51));
      return v3(SKY.x + s.x + Math.cos(a) * q, SKY.h + s.y - t * s.deep + slip(s, a, t), SKY.z + s.z + Math.sin(a) * q);
    });
  const mids = at.slice(1).map((t, k) => (k ? at[k] + (t - at[k]) * 0.4 : 0));
  for (let k = 0; k + 1 < at.length; k++) {
    const [t0, t1, m] = [at[k], at[k + 1], mids[k]];
    const last = k + 2 === at.length;
    shape.band([ring(0.985, m, t0, k), ring(1.01, m, t0 + (t1 - t0) * 0.3, k, 0.02), ring(last ? 0.6 : 0.995, m, t0 + (t1 - t0) * 0.75, k, 0.03), ring(last ? 0.02 : 0.945, m, t1, k)]);
    // The underside, in to where the next bed begins; where that stands farther out it is a ledge.
    if (!last) shape.band([ring(0.945, m, t1, k), ring(0.985, mids[k + 1], t1, k + 1)], 'under');
  }
}

/** The island in the sky: a flat top on a mountain that hangs upside down, in beds of rock with smaller peaks around it. */
export function islandShape(): { pos: number[]; nor: number[]; idx: number[] } {
  const shape = new Shape();
  const round = (r: number, y: number): Vec[] =>
    Array.from({ length: BODY.seg }, (_, i) => {
      const a = (i / BODY.seg) * Math.PI * 2;
      return v3(SKY.x + Math.cos(a) * r, SKY.h + y, SKY.z + Math.sin(a) * r);
    });
  shape.band([round(0, 0), round(8, 0), round(SKY.r - 1, 0)], 'top');
  shape.band([round(SKY.r - 1, 0), round(SKY.r - 0.35, -0.06), round(SKY.r, -0.32), round(BODY.r * 0.985, BODY.y)]);
  for (const s of [BODY, ...PEAKS]) spire(shape, s);
  return { ...shape, idx: seen(shape) };
}
/** The triangles anybody can see, without those deep inside another spire, and the outermost first: what they hide is then never painted. */
function seen({ pos, nor, idx }: Shape): number[] {
  const buried = (i: number): boolean =>
    [BODY, ...PEAKS].some((s) => {
      const t = (SKY.h + s.y - pos[i * 3 + 1]) / s.deep;
      // Folds and faults move a bed by up to 2.6 m, and no gully is deeper than three tenths.
      const [up, down] = [t - 2.6 / s.deep, t + 2.6 / s.deep];
      return up > 0 && down < 1 && Math.hypot(pos[i * 3] - SKY.x - s.x, pos[i * 3 + 2] - SKY.z - s.z) < s.r * wide(down) * 0.66;
    });
  const tris: { at: number; out: number }[] = [];
  for (let at = 0; at < idx.length; at += 3) {
    const own = [idx[at], idx[at + 1], idx[at + 2]];
    if (own.every(buried)) continue;
    let out = 0;
    for (const i of own) out += (pos[i * 3] - SKY.x) * nor[i * 3] + (pos[i * 3 + 1] - SKY.h + 6) * nor[i * 3 + 1] + (pos[i * 3 + 2] - SKY.z) * nor[i * 3 + 2];
    tris.push({ at, out });
  }
  return tris.sort((a, b) => b.out - a.out).flatMap(({ at }) => [idx[at], idx[at + 1], idx[at + 2]]);
}
export function skyIsland(scene: Scene, mat: Material): Mesh {
  const shape = islandShape();
  const d = new VertexData();
  d.positions = shape.pos;
  d.normals = shape.nor;
  d.indices = shape.idx;
  const m = new Mesh('skyisland', scene);
  d.applyToMesh(m);
  m.material = mat;
  m.receiveShadows = true;
  m.isPickable = false;
  m.freezeWorldMatrix();
  tellParts(m, partsFor(shape));
  return m;
}

/** Hangs green and loose rock from the island, the same way every time. The two streams fall free. */
export function hangings(put: (kind: HangKind, at: Vec, q: Quat, size: number) => void): void {
  const rnd = (i: number, k: number): number => 0.5 + 0.5 * noise2(i * 7.31 + k * 3.7, k * 11.9 - i, 71);
  /** On the side of the island, so deep under its lawn, `off` metres out of the rock. */
  const side = (a: number, down: number, off: number): Vec => {
    const t = Math.max(0, down + BODY.y) / BODY.deep;
    const r = reach(BODY, a, t, 1) + off;
    return v3(SKY.x + Math.cos(a) * r, SKY.h - down, SKY.z + Math.sin(a) * r);
  };
  const yaw = (a: number): number => Math.PI / 2 - a;
  const wet = (a: number): boolean => Math.abs(Math.sin(a)) < 0.17;
  for (let i = 0; i < 22; i++) {
    const a = (i + rnd(i, 1) * 0.8) * 0.2856;
    if (!wet(a)) put(i % 3 ? 'moss' : 'bare', side(a, 1.6 + rnd(i, 2) * 6.5, -0.15), qYaw(yaw(a)), 0.9 + rnd(i, 3) * 0.9);
  }
  for (let i = 0; i < 64; i++) {
    const a = i * 0.0982 + rnd(i, 4) * 0.08;
    const damp = noise2(Math.cos(a) * 2.4 + 5, Math.sin(a) * 2.4, 81);
    if (wet(a) || damp < -0.25) continue;
    const size = 1.1 + rnd(i, 5) * 0.7;
    // One below the other, for as long as the curtain is.
    for (let k = 0, n = 1 + Math.floor((damp + 0.3) * 3.4 * rnd(i, 6) + 0.6); k < n; k++) put('vine', side(a, 0.25 + k * 1.45 * size, 0.12 + (k ? 0.1 : 0)), qYaw(yaw(a)), size * (1 - 0.1 * k));
    if (i % 3 === 0) put('fern', side(a, 0.5 + rnd(i, 7) * 3, 0.05), qYaw(yaw(a)), 0.9 + rnd(i, 8) * 0.8);
  }
}
