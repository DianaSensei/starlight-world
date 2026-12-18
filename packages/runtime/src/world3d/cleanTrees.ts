/**
 * Stylized trees built in code for the clean look (`?look=clean`): a trunk and a few flat-shaded blobs or cones, coloured per
 * vertex (light on top, a cool teal green underneath), no textures. One mesh per kind of tree, so a forest costs one draw
 * call per kind. Heights are 1 (the caller scales), the foot is at the origin.
 */
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData.js';
import type { Scene } from '@babylonjs/core/scene.js';

export type CleanKind = 'oak' | 'birch' | 'willow' | 'fruit' | 'pine' | 'fir' | 'dead';

/** The kind of clean tree for a model name, or null when the name is not a tree. */
export function cleanKindOf(name: string): CleanKind | null {
  const m = /^tree_real_(oak|birch|willow|fruit|pine|fir|dead)$/.exec(name);
  return m ? (m[1] as CleanKind) : null;
}

/** Half the crown's width, in tree heights. */
export const CLEAN_RADIUS: Record<CleanKind, number> = { oak: 0.3, birch: 0.22, willow: 0.38, fruit: 0.26, pine: 0.26, fir: 0.21, dead: 0.15 };

type V3 = [number, number, number];
type C3 = [number, number, number];

/** 0xRRGGBB (sRGB) to linear, the way vertex colours are read. */
const lin = (hex: number): C3 => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255].map((v) => v ** 2.2) as C3;
const mixC = (a: C3, b: C3, t: number): C3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hash = (a: number, b: number, c: number): number => {
  let h = (Math.round(a * 997) * 374761393 + Math.round(b * 997) * 668265263 + Math.round(c * 997) * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

class Soup {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  indices: number[] = [];

  /** One flat triangle. */
  tri(a: V3, b: V3, c: V3, col: C3): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const base = this.positions.length / 3;
    for (const p of [a, b, c]) {
      this.positions.push(p[0], p[1], p[2]);
      this.normals.push(nx, ny, nz);
      this.colors.push(col[0], col[1], col[2], 1);
    }
    this.indices.push(base, base + 1, base + 2);
  }
}

const T = (1 + Math.sqrt(5)) / 2;
const ICO: V3[] = [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]];
const FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const mid = (a: V3, b: V3): V3 => unit([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);

/** A lumpy ellipsoid of flat faces, light on the sunny top and dark underneath. */
function blob(s: Soup, c: V3, r: V3, top: C3, bottom: C3, seed: number, detail = 1): void {
  const at = (u: V3): V3 => {
    const lump = 1 + (hash(u[0] + seed, u[1], u[2]) - 0.5) * 0.2; // the same point always gets the same bump, so the faces meet
    return [c[0] + u[0] * r[0] * lump, c[1] + u[1] * r[1] * lump, c[2] + u[2] * r[2] * lump];
  };
  for (const f of FACES) {
    const [a, b, d] = f.map((i) => unit(ICO[i])) as [V3, V3, V3];
    const tris: [V3, V3, V3][] = detail > 0 ? [[a, mid(a, b), mid(a, d)], [b, mid(b, d), mid(b, a)], [d, mid(d, a), mid(d, b)], [mid(a, b), mid(b, d), mid(d, a)]] : [[a, b, d]];
    for (const [p, q, w] of tris) {
      const ny = (p[1] + q[1] + w[1]) / 3;
      const t = Math.min(1, Math.max(0, 0.5 + ny * 0.62 + (hash(p[0], q[1], w[2]) - 0.5) * 0.14));
      s.tri(at(p), at(q), at(w), mixC(bottom, top, t));
    }
  }
}

/** A cone of `sides` flat faces. */
function cone(s: Soup, x: number, y0: number, z: number, r: number, h: number, sides: number, base: C3, tip: C3): void {
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const j = hash(i, y0, r) * 0.08;
    s.tri([x + Math.cos(a1) * r, y0, z + Math.sin(a1) * r], [x + Math.cos(a0) * r, y0, z + Math.sin(a0) * r], [x, y0 + h, z], mixC(base, tip, 0.45 + j));
  }
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    s.tri([x, y0, z], [x + Math.cos(a0) * r, y0, z + Math.sin(a0) * r], [x + Math.cos(a1) * r, y0, z + Math.sin(a1) * r], mixC(base, [0, 0, 0], 0.35));
  }
}

/** A tapered limb between two points (6 sides). */
function limb(s: Soup, from: V3, to: V3, r0: number, r1: number, c0: C3, c1: C3): void {
  const ax: V3 = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
  const ref: V3 = Math.abs(ax[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = unit([ax[1] * ref[2] - ax[2] * ref[1], ax[2] * ref[0] - ax[0] * ref[2], ax[0] * ref[1] - ax[1] * ref[0]]);
  const w: V3 = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
  const ring = (p: V3, r: number, k: number): V3 => [p[0] + (Math.cos(k) * u[0] + Math.sin(k) * w[0]) * r, p[1] + (Math.cos(k) * u[1] + Math.sin(k) * w[1]) * r, p[2] + (Math.cos(k) * u[2] + Math.sin(k) * w[2]) * r];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const k0 = (i / n) * Math.PI * 2;
    const k1 = ((i + 1) / n) * Math.PI * 2;
    const col = mixC(c0, c1, 0.5);
    s.tri(ring(from, r0, k0), ring(from, r0, k1), ring(to, r1, k1), col);
    s.tri(ring(from, r0, k0), ring(to, r1, k1), ring(to, r1, k0), col);
  }
}

const BARK = lin(0x6b4a32);
const BARK_DARK = lin(0x4e3624);

function build(kind: CleanKind): Soup {
  const s = new Soup();
  switch (kind) {
    case 'oak': {
      limb(s, [0, 0, 0], [0, 0.45, 0], 0.05, 0.032, BARK, BARK_DARK);
      const top = lin(0x86c94f);
      const bot = lin(0x2c7a44);
      blob(s, [0, 0.62, 0], [0.27, 0.24, 0.27], top, bot, 1);
      blob(s, [0.17, 0.52, 0.04], [0.19, 0.17, 0.19], top, bot, 2);
      blob(s, [-0.17, 0.53, -0.03], [0.19, 0.17, 0.19], top, bot, 3);
      blob(s, [0.02, 0.8, -0.03], [0.2, 0.2, 0.2], top, bot, 4);
      blob(s, [-0.04, 0.55, 0.17], [0.17, 0.15, 0.17], top, bot, 5);
      break;
    }
    case 'birch': {
      const pale = lin(0xeae4d4);
      limb(s, [0, 0, 0], [0, 0.55, 0], 0.035, 0.024, pale, lin(0xcfc8b6));
      const top = lin(0xb1de5e);
      const bot = lin(0x4a9a47);
      blob(s, [0, 0.7, 0], [0.19, 0.24, 0.19], top, bot, 6);
      blob(s, [0.09, 0.56, 0.05], [0.14, 0.15, 0.14], top, bot, 7);
      blob(s, [-0.09, 0.84, -0.02], [0.13, 0.15, 0.13], top, bot, 8);
      break;
    }
    case 'willow': {
      limb(s, [0, 0, 0], [0, 0.4, 0], 0.055, 0.035, BARK, BARK_DARK);
      const top = lin(0x9bd462);
      const bot = lin(0x3a8a49);
      blob(s, [0, 0.62, 0], [0.34, 0.26, 0.34], top, bot, 9);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        blob(s, [Math.cos(a) * 0.3, 0.36, Math.sin(a) * 0.3], [0.1, 0.27, 0.1], top, bot, 10 + i, 0);
      }
      break;
    }
    case 'fruit': {
      limb(s, [0, 0, 0], [0, 0.42, 0], 0.05, 0.032, BARK, BARK_DARK);
      const top = lin(0x7cc24d);
      const bot = lin(0x2f7c46);
      blob(s, [0, 0.64, 0], [0.26, 0.24, 0.26], top, bot, 20);
      blob(s, [0.15, 0.55, 0.05], [0.17, 0.16, 0.17], top, bot, 21);
      blob(s, [-0.15, 0.56, -0.04], [0.17, 0.16, 0.17], top, bot, 22);
      blob(s, [0.01, 0.82, 0], [0.17, 0.16, 0.17], top, bot, 23);
      const red = lin(0xe5503f);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const yy = 0.5 + (i % 3) * 0.12;
        blob(s, [Math.cos(a) * 0.25, yy, Math.sin(a) * 0.25], [0.035, 0.035, 0.035], red, mixC(red, [0, 0, 0], 0.3), 30 + i, 0);
      }
      break;
    }
    case 'pine':
    case 'fir': {
      const k = kind === 'fir' ? 0.8 : 1;
      limb(s, [0, 0, 0], [0, 0.25, 0], 0.04, 0.03, BARK, BARK_DARK);
      const base = lin(0x1d6a52);
      const tip = lin(0x4aa466);
      cone(s, 0, 0.14, 0, 0.3 * k, 0.34, 7, base, tip);
      cone(s, 0, 0.34, 0, 0.24 * k, 0.32, 7, base, tip);
      cone(s, 0, 0.54, 0, 0.17 * k, 0.3, 7, base, tip);
      cone(s, 0, 0.72, 0, 0.1 * k, 0.28, 7, base, tip);
      break;
    }
    case 'dead': {
      const wood = lin(0x8a7a68);
      const dark = lin(0x5f5246);
      limb(s, [0, 0, 0], [0, 0.62, 0], 0.045, 0.02, wood, dark);
      limb(s, [0, 0.38, 0], [0.22, 0.62, 0.04], 0.022, 0.01, wood, dark);
      limb(s, [0, 0.46, 0], [-0.2, 0.74, -0.05], 0.02, 0.01, wood, dark);
      limb(s, [0, 0.55, 0], [0.04, 0.82, 0.2], 0.018, 0.008, wood, dark);
      break;
    }
  }
  return s;
}

/** The mesh of one kind of clean tree. The caller gives it a material (white, vertex colours do the colouring). */
export function cleanTreeMesh(scene: Scene, kind: CleanKind): Mesh {
  const s = build(kind);
  const data = new VertexData();
  data.positions = s.positions;
  data.normals = s.normals;
  data.colors = s.colors;
  data.indices = s.indices;
  const m = new Mesh(`clean_${kind}`, scene);
  data.applyToMesh(m);
  m.isPickable = false;
  return m;
}
