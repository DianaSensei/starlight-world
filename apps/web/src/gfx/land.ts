import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BUILDINGS, byRack, coldness, CRAGS, DEPOTS, fireness, inFair, MAP, MAP_D, MAP_W, noise2, onCove, PADS, qYaw, qAxis, qMul, resourceNodes, roadX, SKY, Terrain, v3, type Quat, type Vec, ZONES } from '@starlight/sim';
import { Batch, type Model } from './kit';
import type { Sight } from './sight';
import { slopes } from './slopes';

/** The bed goes on this far behind the end of the map, metres: clear water would show that there is nothing. */
const BEYOND = 260;
/** Ground of the whole map, and the bed around it. */
export function landMesh(scene: Scene, t: Terrain, mat: Material): Mesh {
  const [n, rim] = [t.w * t.d, 2 * (t.w + t.d) - 4];
  const pos = new Float32Array((n + rim) * 3);
  const nor = new Float32Array((n + rim) * 3);
  const idx = new Uint32Array(((t.w - 1) * (t.d - 1) + rim) * 6);
  const h = (i: number, j: number): number => t.heights[Math.min(t.d - 1, Math.max(0, j)) * t.w + Math.min(t.w - 1, Math.max(0, i))];
  let o = 0;
  for (let j = 0; j < t.d; j++)
    for (let i = 0; i < t.w; i++) {
      const k = (j * t.w + i) * 3;
      pos[k] = MAP.x0 + i;
      pos[k + 1] = h(i, j);
      pos[k + 2] = MAP.z0 + j;
      const dx = h(i - 1, j) - h(i + 1, j);
      const dz = h(i, j - 1) - h(i, j + 1);
      const l = Math.hypot(dx, 2, dz);
      nor[k] = dx / l;
      nor[k + 1] = 2 / l;
      nor[k + 2] = dz / l;
      if (i < t.w - 1 && j < t.d - 1) {
        const a = j * t.w + i;
        // Winding for a right-handed scene; the diagonal matches the physics height field.
        idx.set([a, a + 1, a + t.w, a + 1, a + t.w + 1, a + t.w], o);
        o += 6;
      }
    }
  const edge = (r: number): [number, number] => (r < t.w ? [r, 0] : r < t.w + t.d - 1 ? [t.w - 1, r - t.w + 1] : r < 2 * t.w + t.d - 2 ? [2 * t.w + t.d - 3 - r, t.d - 1] : [0, rim - r]);
  // Once round the edge, and every point of it again far outside.
  for (let r = 0; r < rim; r++) {
    const [i, j] = edge(r);
    const [a, k] = [j * t.w + i, (n + r) * 3];
    pos[k] = pos[a * 3] + BEYOND * (i ? (i < t.w - 1 ? 0 : 1) : -1);
    pos[k + 1] = pos[a * 3 + 1] - 2;
    pos[k + 2] = pos[a * 3 + 2] + BEYOND * (j ? (j < t.d - 1 ? 0 : 1) : -1);
    nor[k + 1] = 1;
    const e = (r + 1) % rim;
    const [i1, j1] = edge(e);
    const b = j1 * t.w + i1;
    idx.set([a, n + r, b, b, n + r, n + e], o);
    o += 6;
  }
  const d = new VertexData();
  d.positions = pos;
  d.normals = nor;
  d.indices = idx;
  const m = new Mesh('land', scene);
  d.applyToMesh(m);
  m.material = mat;
  m.receiveShadows = true;
  m.isPickable = false;
  m.freezeWorldMatrix();
  return m;
}

/** The island in the sky: a flat top on an upside-down mountain. */
export function skyIsland(scene: Scene, mat: Material): Mesh {
  const seg = 48;
  const rings: [number, number][] = [[0, 0], [8, 0], [SKY.r - 1, 0], [SKY.r, -0.3], [SKY.r * 0.98, -2.4], [SKY.r * 0.8, -6], [SKY.r * 0.52, -11], [SKY.r * 0.25, -17], [0.02, -22.5]];
  const pos: number[] = [];
  const idx: number[] = [];
  rings.forEach(([r, y], k) => {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const n = k > 3 ? 1 + 0.22 * noise2(Math.cos(a) * 2 + k, Math.sin(a) * 2, 4) : 1;
      pos.push(SKY.x + Math.cos(a) * r * n, SKY.h + y * (k > 3 ? 1 + 0.18 * noise2(Math.cos(a) * 1.3 + k, Math.sin(a) * 1.3, 8) : 1), SKY.z + Math.sin(a) * r * n);
    }
  });
  for (let k = 0; k < rings.length - 1; k++)
    for (let i = 0; i < seg; i++) {
      const a = k * seg + i;
      const b = k * seg + ((i + 1) % seg);
      idx.push(a, a + seg, b, b, a + seg, b + seg);
    }
  const nor: number[] = [];
  VertexData.ComputeNormals(pos, idx, nor, { useRightHandedSystem: true });
  if (nor[1] < 0) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  VertexData.ComputeNormals(pos, idx, nor, { useRightHandedSystem: true });
  // Front faces run the other way round in a right-handed scene.
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  for (let i = 0; i < seg * 3; i++) {
    nor[i * 3] = 0;
    nor[i * 3 + 1] = 1;
    nor[i * 3 + 2] = 0;
  }
  const d = new VertexData();
  d.positions = pos;
  d.normals = nor;
  d.indices = idx;
  const m = new Mesh('skyisland', scene);
  d.applyToMesh(m);
  m.material = mat;
  m.receiveShadows = true;
  m.isPickable = false;
  return m;
}

/** The four lawns of the home yard, between the paved court, the paths and the ring walk; the ground shader draws the same shape. */
function yardLawn(x: number, z: number): boolean {
  const dx = Math.abs(x + 72);
  const dz = Math.abs(z - 40);
  const r = Math.hypot(dx, dz);
  return r > 9.1 && r < 17.2 && Math.min(dx, dz) > 2;
}

const TAKEN = [...BUILDINGS.map((b) => ({ x: b.x, z: b.z, r: b.half ? Math.max(b.half[0], b.half[2]) + 0.8 : 1 })), ...Object.values(DEPOTS), ...Object.values(ZONES).map((z) => ({ ...z, r: z.r + 0.4 }))];
/** On or right beside a building, a store or a court. */
export const taken = (x: number, z: number, m = 0): boolean => TAKEN.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + m);

/** Open meadow: not a pad, a road or a building. `verge`: how much closer to the road it may come, m. */
export const isFree = (avoid: (x: number, z: number) => boolean, verge = 0) => (x: number, z: number, m = 0): boolean =>
  (PADS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r - (p.id === 'market' ? 0 : 2) + m) || (m === 0 && yardLawn(x, z))) &&
  !(Math.abs(x - roadX(z)) < 2.8 - verge + m && z > -62 && z < 15) &&
  !(Math.abs(z - 40) < 2.6 - verge + m && x > -56 && x < -8) &&
  !onCove(x, z, m) &&
  !inFair(x, z, m + 0.2) &&
  !byRack(x, z, m) &&
  !avoid(x, z);

/** From here on flowers are drawn with a lighter model, metres. */
const NEAR = 11;
/** Paints of whole drifts of flowers. */
const DRIFTS = [9, 9, 8, 5, 3, 1, 6, 8] as const;

interface Sprig {
  /** Flowers and mushrooms have their season; grass is there all year. */
  kind: 'grass' | 'flower' | 'shroom';
  /** The same plant for different distances. */
  batches: readonly Batch[];
  at: Vec;
  yaw: number;
  size: number;
  paint: number;
}

/** Grass, flowers, bushes, palms and pines, scattered the same way every time. */
export class Plants {
  /** Low plants make room when something is built over them. */
  private readonly low: Sprig[] = [];
  private readonly lowBatches: Batch[];
  private readonly all: Batch[] = [];

  constructor(scene: Scene, t: Terrain, kit: Map<string, Model>, mat: Material, density: number, shadow: ShadowGenerator | null, sight: Sight, free: (x: number, z: number, m?: number) => boolean) {
    const make = (n: string, cast = false, far?: number, from?: number): Batch => {
      const b = new Batch(scene, kit.get(n)!, mat, !cast, cast && shadow ? kit.get(`${n}.far`) : undefined);
      if (cast && shadow) shadow.addShadowCaster(b.mesh);
      b.within(sight, cast && !!shadow, true, far, from).begin();
      this.all.push(b);
      return b;
    };
    /** Fine from close by, light from `near` metres on. */
    const duo = (n: string, near: number, cast = true): Pick<Batch, 'add' | 'end'> => {
      const two = [make(n, cast, near), make(`${n}.far`, cast, undefined, near)];
      return { add: (...at) => two.forEach((b) => b.add(...at)), end: () => two.forEach((b) => b.end()) };
    };
    const tall = { bush: make('p_bush', true, 24), bush2: make('p_bush2', true, undefined, 24), pine: make('p_pine', true, 21), pine2: make('p_pine2', true, undefined, 21), palm: make('p_palm', true, 26), palm2: make('p_palm2', true, undefined, 26), rock: duo('p_rock', 22), rockdark: duo('p_rockdark', 22), rocksnow: duo('p_rocksnow', 22), lily: duo('p_lily', 16, false), moss: duo('p_cliff', 40), bare: duo('p_cliff2', 40), dark: duo('p_cliffdark', 40), snow: duo('p_cliffsnow', 40), reef: make('r_rock', false, 14), reef2: make('r_rock2', false, 60, 14) };
    tall.bush.shy = 2.6;
    // What can be dug or picked stands clear of bushes and boulders.
    const nodes = resourceNodes(t);
    const clear = (p: Vec, m: number): boolean => nodes.every((n) => Math.hypot(n.x - p.x, n.z - p.z) > m);
    const boulder = (p: Vec, q: Quat, size: number): void => {
      if (clear(p, 1.5)) tall.rock.add(p, q, size);
    };
    const plant = (kind: 'bush' | 'pine' | 'palm', p: Vec, q: Quat, size: number): void => {
      if (!clear(p, 1.1 + 0.6 * size)) return;
      tall[kind].add(p, q, size);
      tall[`${kind}2`].add(p, q, size);
    };
    for (const c of CRAGS) for (const k of c.kind === 'reef' ? (['reef', 'reef2'] as const) : [c.kind]) tall[k].add(v3(c.x, c.y - 0.1 * c.s, c.z), qMul(qYaw(c.yaw), qAxis(v3(1, 0, 0), c.tilt)), c.s);
    const low = { grass: make('p_grass', false, 90), flower: make('p_flower', false, NEAR), flower2: make('p_flower2', false, 75, NEAR), shroom: make('p_mushroom', false, 13), shroom2: make('p_mushroom.far', false, 80, 13) };
    this.lowBatches = Object.values(low);
    const flower = [low.flower, low.flower2];
    const shroom = [low.shroom, low.shroom2];
    const sprig = (batch: Batch | Batch[], at: Vec, yaw: number, size: number, paint = 0): void => void this.low.push({ kind: batch === flower ? 'flower' : batch === shroom ? 'shroom' : 'grass', batches: Array.isArray(batch) ? batch : [batch], at, yaw, size, paint });
    let s = 7;
    const r = (): number => {
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
    const n = Math.floor(15000 * density);
    for (let i = 0; i < n; i++) {
      const x = MAP.x0 + r() * MAP_W;
      const z = MAP.z0 + r() * MAP_D;
      const y = t.at(x, z);
      const k = r();
      const yaw = r() * 6.28;
      const q = qYaw(yaw);
      const size = 0.7 + r() * 0.7;
      if (y < -0.4) {
        if (y > -2.2 && k < 0.05 && Math.hypot(x - 14, z - 38) < 70) tall.lily.add(v3(x, 0.02, z), q, size);
        continue;
      }
      if (y < 0.9 || t.slope(x, z) > 0.75) continue;
      const cold = coldness(x, z);
      const fire = fireness(x, z);
      const at = v3(x, y - 0.03, z);
      if (cold > 0.5) {
        if (k < 0.045 && free(x, z, 1.5)) plant('pine', at, q, size * 1.1);
        else if (k < 0.08 && free(x, z, 1)) tall.rocksnow.add(at, q, size);
      } else if (fire > 0.5) {
        if (k < 0.05 && free(x, z, 1)) tall.rockdark.add(at, q, size * 1.2);
      } else if (Math.hypot(x - 128, z - 72) < 42) {
        if (k < 0.05 && free(x, z, 0.5)) plant('palm', at, q, 0.8 + r() * 0.4);
        else if (k < 0.1 && free(x, z)) sprig(low.grass, at, yaw, size);
      } else if (y > 1.4) {
        const thick = noise2(x * 0.07, z * 0.07, 2);
        if (!free(x, z)) continue;
        if (k < 0.62) sprig(low.grass, at, yaw, size * (1 + thick * 0.3));
        else if (k < 0.745 && free(x, z, 1)) plant('bush', at, q, size);
        else if (k < 0.755 && free(x, z, 1)) boulder(at, q, size * 0.8);
        else if (k < 0.775 && thick < 0) sprig(shroom, at, yaw, size);
      }
    }
    // Flowers grow in drifts of one colour with a few strangers in between, and bushes and stones gather at their edge.
    for (let i = 0; i < 800; i++) {
      const cx = MAP.x0 + r() * MAP_W;
      const cz = MAP.z0 + r() * MAP_D;
      const [wide, turn, tint, other] = [2.2 + r() * 3.4, r() * 3.14, DRIFTS[Math.floor(r() * DRIFTS.length)], 1 + Math.floor(r() * 8)];
      const meadow = (x: number, z: number): boolean => t.at(x, z) > 1.5 && t.slope(x, z) < 0.6 && coldness(x, z) < 0.1 && fireness(x, z) < 0.1 && Math.hypot(x - 128, z - 72) > 42;
      if (!meadow(cx, cz) || !free(cx, cz, 0.5)) continue;
      const spot = (d: number, a: number): [number, number] => {
        const [u, v] = [Math.cos(a) * d * wide, Math.sin(a) * d * wide * 0.55];
        return [cx + u * Math.cos(turn) - v * Math.sin(turn), cz + u * Math.sin(turn) + v * Math.cos(turn)];
      };
      for (let j = 0; j < wide * wide * 3.2 * density; j++) {
        const d = Math.sqrt(r());
        const [x, z] = spot(d, r() * 6.28);
        if (meadow(x, z) && free(x, z)) sprig(flower, v3(x, t.at(x, z) - 0.03, z), r() * 6.28, (1.25 - 0.45 * d) * (0.8 + r() * 0.5), r() < 0.86 ? tint : other);
      }
      const side = r() * 6.28;
      for (let j = 0; j < 4; j++) {
        const [x, z] = spot(1.1 + r() * 0.25, side + j * 0.42);
        if (meadow(x, z) && free(x, z, 1)) {
          const [p, q] = [v3(x, t.at(x, z) - 0.05, z), qYaw(r() * 6.28)];
          if (j === 2) boulder(p, q, 0.55 + r() * 0.3);
          else plant('bush', p, q, 0.6 + r() * 0.75);
        }
      }
    }
    for (let i = 0; i < 90 * density; i++) {
      const a = r() * 6.28;
      const d = Math.sqrt(r()) * (SKY.r - 2);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (Math.hypot(x, z - 7) < 5 || Math.hypot(x, z + 6) < 4) continue;
      const at = v3(SKY.x + x, SKY.h - 0.02, SKY.z + z);
      if (r() < 0.7) sprig(low.grass, at, a * 3, 0.8 + r() * 0.6);
      else sprig(flower, at, a * 3, 1, 1 + Math.floor(r() * 8));
    }
    const steep = { fern: make('p_fern', false, 55), vine: make('p_vine', false, 70), scree: make('p_scree', false, 60), screedark: make('p_screedark', false, 60), rocksnow: tall.rocksnow };
    slopes(t, density, free, (kind, at, q, size, yaw) => (kind === 'grass' ? sprig(low.grass, at, yaw, size) : void steep[kind].add(at, q, size)));
    for (const x of [...Object.values(tall), ...Object.values(steep)]) x.end();
    this.clear(() => false);
  }

  /** Hands over what is in view now. */
  sort(): void {
    for (const b of this.all) b.sort();
  }

  /** Draws the low plants again, leaving out covered ground and what is not in season. */
  clear(covered: (x: number, z: number) => boolean, season: readonly number[] = [1, 0, 0, 0]): void {
    const share = { grass: 1 - 0.7 * season[3], flower: season[0] + 0.75 * season[1] + 0.2 * season[2], shroom: 0.4 * season[0] + 0.2 * season[1] + season[2] };
    for (const b of this.lowBatches) b.begin();
    for (const p of this.low) if ((p.yaw * 7.3) % 1 < share[p.kind] && !covered(p.at.x, p.at.z)) for (const b of p.batches) b.add(p.at, qYaw(p.yaw), p.size, p.size, p.size, p.paint);
    for (const b of this.lowBatches) b.end();
  }
}
