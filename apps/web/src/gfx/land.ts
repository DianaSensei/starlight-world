import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { Material } from '@babylonjs/core/Materials/material';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import { BUILDINGS, byRack, coldness, CRAGS, DEPOTS, fireness, inFair, MAP, MAP_D, MAP_W, noise2, offPond, onCove, PADS, qYaw, qAxis, qMul, resourceNodes, roadX, SKY, Terrain, v3, type Quat, type Vec, ZONES } from '@starlight/sim';
import { hangings } from './isle';
import { Batch, type Model } from './kit';
import { partsFor, tellParts } from './parts';
import { shrubAt } from './shrubs';
import type { Sight } from './sight';
import { slopes } from './slopes';
import { Levels } from './thinner';

/** The bed goes on this far behind the end of the map, metres: clear water would show that there is nothing. */
const BEYOND = 260;
/** The ground is cut into squares this wide, metres: only those in sight are drawn. */
const TILE = 45;
interface Ground {
  pos: Float32Array;
  nor: Float32Array;
  idx: Uint32Array;
}
/** The squares of the ground, and last of all the bed around the map. */
export function landTiles(t: Terrain): Ground[] {
  const h = (i: number, j: number): number => t.heights[Math.min(t.d - 1, Math.max(0, j)) * t.w + Math.min(t.w - 1, Math.max(0, i))];
  const out: Ground[] = [];
  for (let j0 = 0; j0 < t.d - 1; j0 += TILE)
    for (let i0 = 0; i0 < t.w - 1; i0 += TILE) {
      const [w, d] = [Math.min(TILE, t.w - 1 - i0) + 1, Math.min(TILE, t.d - 1 - j0) + 1];
      const g = { pos: new Float32Array(w * d * 3), nor: new Float32Array(w * d * 3), idx: new Uint32Array((w - 1) * (d - 1) * 6) };
      let o = 0;
      for (let v = 0; v < d; v++)
        for (let u = 0; u < w; u++) {
          const [a, i, j] = [v * w + u, i0 + u, j0 + v];
          g.pos.set([MAP.x0 + i, h(i, j), MAP.z0 + j], a * 3);
          const dx = h(i - 1, j) - h(i + 1, j);
          const dz = h(i, j - 1) - h(i, j + 1);
          const l = Math.hypot(dx, 2, dz);
          g.nor.set([dx / l, 2 / l, dz / l], a * 3);
          if (u === w - 1 || v === d - 1) continue;
          // Winding for a right-handed scene; the diagonal matches the physics height field.
          g.idx.set([a, a + 1, a + w, a + 1, a + w + 1, a + w], o);
          o += 6;
        }
      out.push(g);
    }
  // Once round the edge, and every point of it again far outside.
  const rim = 2 * (t.w + t.d) - 4;
  const g = { pos: new Float32Array(rim * 6), nor: new Float32Array(rim * 6), idx: new Uint32Array(rim * 6) };
  const edge = (r: number): [number, number] => (r < t.w ? [r, 0] : r < t.w + t.d - 1 ? [t.w - 1, r - t.w + 1] : r < 2 * t.w + t.d - 2 ? [2 * t.w + t.d - 3 - r, t.d - 1] : [0, rim - r]);
  for (let r = 0; r < rim; r++) {
    const [i, j] = edge(r);
    const [x, y, z] = [MAP.x0 + i, h(i, j), MAP.z0 + j];
    g.pos.set([x, y, z], r * 3);
    g.pos.set([x + BEYOND * (i ? (i < t.w - 1 ? 0 : 1) : -1), y - 2, z + BEYOND * (j ? (j < t.d - 1 ? 0 : 1) : -1)], (rim + r) * 3);
    g.nor[r * 3 + 1] = g.nor[(rim + r) * 3 + 1] = 1;
    const e = (r + 1) % rim;
    g.idx.set([r, rim + r, e, e, rim + r, rim + e], r * 6);
  }
  out.push(g);
  return out;
}
/** Ground of the whole map, and the bed around it: every square has fewer triangles the farther away it is. */
export class Land {
  private readonly squares: { m: Mesh; levels: Levels; low: Vec; high: Vec }[] = [];
  constructor(scene: Scene, t: Terrain, mat: Material) {
    for (const g of landTiles(t)) {
      const d = new VertexData();
      d.positions = g.pos;
      d.normals = g.nor;
      d.indices = g.idx;
      const m = new Mesh('land', scene);
      d.applyToMesh(m);
      m.material = mat;
      m.receiveShadows = true;
      m.isPickable = false;
      m.freezeWorldMatrix();
      tellParts(m, partsFor(g));
      const { minimum: low, maximum: high } = m.getBoundingInfo();
      this.squares.push({ m, levels: new Levels(m, g, m.subMeshes), low, high });
    }
    // The bed has no triangle too many, and its rim is the rim of the map.
    this.squares.pop();
  }
  /** Has the card start on the shaders, as soon as the pictures they need are decoded. */
  async prepare(): Promise<void> {
    for (let i = 0; i < 25 && this.squares.filter(({ m }) => !m.isReady(true) && !m.subMeshes[0].effect).length; i++) await new Promise((ok) => setTimeout(ok, 20));
  }
  /** As many triangles as the eye can tell from the whole ground. */
  fit(sight: Sight): void {
    if (sight.thinner) for (const { m, levels, low, high } of this.squares) if (levels.fit(sight.thinner, sight.gap(low, high) * sight.dot)) m.subMeshes = levels.now;
  }
}

/** The four lawns of the home yard, between the paved court, the paths and the ring walk; the ground shader draws the same shape. */
function yardLawn(x: number, z: number): boolean {
  const dx = Math.abs(x + 72);
  const dz = Math.abs(z - 40);
  const r = Math.hypot(dx, dz);
  return r > 9.1 && r < 17.2 && Math.min(dx, dz) > 2;
}

const TAKEN = [...BUILDINGS.map((b) => ({ x: b.x, z: b.z, r: b.half ? Math.max(b.half[0], b.half[2]) + 0.8 : 1 })), ...Object.values(DEPOTS), ...Object.values(ZONES).map((z) => ({ ...z, r: z.r + 0.4 }))];
/** The yard where goods wait, which is paved. */
const onYard = (x: number, z: number, m: number): boolean => Math.abs(x - DEPOTS.home.x) < 2.66 + m && Math.abs(z - DEPOTS.home.z) < 2.52 + m;
/** The way through the garden in the clouds, and the mat of whoever mends its lantern. */
const inGarden = (x: number, z: number, m: number): boolean => (Math.abs(x - SKY.x) < 1.02 + m && z > SKY.z - 4.1 - m && z < SKY.z + 2.95 + m) || Math.hypot(x - SKY.x - 2.62, z - SKY.z + 5.05) < 0.72 + m;
/** On or right beside a building, a store or a court. */
export const taken = (x: number, z: number, m = 0): boolean => onYard(x, z, m) || inGarden(x, z, m) || TAKEN.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + m) || (z < -98 && x < -76 && offPond(x, z) < m + 0.3);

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
/** Plants with a light twin, their name + 2, and from how far away on it stands for them, metres. */
export const TWIN = { p_bush: 24, p_hibis: 20, p_taro: 24, p_ti: 20, p_pine: 21, p_palm: 26 } as const;
/** Rocks and cliffs are drawn with their lightest model from here on. */
const LOW = 58;
/** Bushes and palms, too. */
const FAINT = 52;
/** And vines from here on. */
const VINE = 20;
/** Paints of whole drifts of flowers. */
const DRIFTS = [9, 9, 8, 5, 3, 1, 6, 8] as const;
/** Paints of single flowers in between: every one but the greens. */
const STRAYS = [1, 2, 3, 5, 6, 8, 9] as const;
/** Drifts of these paints, red and violet, are salvia with upright spikes; the others are daisies. */
const SPIKES: readonly number[] = [1, 5];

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
    /** `of`: the fine model of the same thing. */
    const make = (n: string, cast = false, far?: number, from?: number, of = n.replaceAll('.far', '')): Batch => {
      const b = new Batch(scene, kit.get(n)!, mat, !cast, cast && shadow ? kit.get(`${n}.far`) : undefined);
      if (cast && shadow) shadow.addShadowCaster(b.mesh);
      b.within(sight, cast && !!shadow, true, far, from, kit.get(of)!.reach).begin();
      this.all.push(b);
      return b;
    };
    /** Fine from close by, light from `near` metres on, and a mere block from `LOW` metres on where there is such a model. */
    const steps = (n: string, near: number, cast = true): Pick<Batch, 'add' | 'end'> => {
      const low = kit.has(`${n}.far.far`);
      const all = [make(n, cast, near), make(`${n}.far`, cast, low ? LOW : undefined, near)];
      if (low) all.push(make(`${n}.far.far`, cast, undefined, LOW));
      return { add: (...at) => all.forEach((b) => b.add(...at)), end: () => all.forEach((b) => b.end()) };
    };
    /** What a plant is from `near` metres on, and its lightest model, which casts the shadows of both. */
    const light = (n: string, near: number): Pick<Batch, 'add' | 'end'> => {
      const all = [make(n, true, FAINT, near, n.slice(0, -1)), make(`${n}.far`, true, undefined, FAINT, n.slice(0, -1))];
      return { add: (...at) => all.forEach((b) => b.add(...at)), end: () => all.forEach((b) => b.end()) };
    };
    const tall = { bush: make('p_bush', true, TWIN.p_bush), bush2: light('p_bush2', TWIN.p_bush), hibis: make('p_hibis', true, TWIN.p_hibis), hibis2: light('p_hibis2', TWIN.p_hibis), taro: make('p_taro', true, TWIN.p_taro), taro2: light('p_taro2', TWIN.p_taro), ti: make('p_ti', true, TWIN.p_ti), ti2: light('p_ti2', TWIN.p_ti), pine: make('p_pine', true, TWIN.p_pine), pine2: light('p_pine2', TWIN.p_pine), palm: make('p_palm', true, TWIN.p_palm), palm2: light('p_palm2', TWIN.p_palm), rock: steps('p_rock', 22), rockdark: steps('p_rockdark', 22), rocksnow: steps('p_rocksnow', 22), lily: steps('p_lily', 16, false), moss: steps('p_cliff', 24), bare: steps('p_cliff2', 24), dark: steps('p_cliffdark', 24), snow: steps('p_cliffsnow', 24), reef: make('r_rock', false, 14), reef2: make('r_rock2', false, 60, 14, 'r_rock') };
    for (const b of [tall.bush, tall.hibis, tall.taro, tall.ti]) b.shy = 2.6;
    // What can be dug or picked stands clear of bushes and boulders.
    const nodes = resourceNodes(t);
    const clear = (p: Vec, m: number): boolean => nodes.every((n) => Math.hypot(n.x - p.x, n.z - p.z) > m);
    const boulder = (p: Vec, q: Quat, size: number): void => {
      if (clear(p, 1.5)) tall.rock.add(p, q, size);
    };
    const plant = (kind: 'bush' | 'pine' | 'palm', p: Vec, q: Quat, size: number): void => {
      if (!clear(p, 1.1 + 0.6 * size)) return;
      const a = kind === 'bush' ? shrubAt(p) : { kind, size: 1, paint: 0 };
      const k = size * a.size;
      tall[a.kind].add(p, q, k, k, k, a.paint);
      tall[`${a.kind}2`].add(p, q, k, k, k, a.paint);
    };
    for (const c of CRAGS) for (const k of c.kind === 'reef' ? (['reef', 'reef2'] as const) : [c.kind]) tall[k].add(v3(c.x, c.y - 0.1 * c.s, c.z), qMul(qYaw(c.yaw), qAxis(v3(1, 0, 0), c.tilt)), c.s);
    const low = { grass: make('p_grass', false, 90), flower: make('p_flower', false, NEAR), flower2: make('p_flower2', false, 75, NEAR, 'p_flower'), spike: make('p_spike', false, NEAR), spike2: make('p_spike2', false, 75, NEAR, 'p_spike'), shroom: make('p_mushroom', false, 13), shroom2: make('p_mushroom.far', false, 80, 13) };
    this.lowBatches = Object.values(low);
    const flower = [low.flower, low.flower2];
    const spike = [low.spike, low.spike2];
    const shroom = [low.shroom, low.shroom2];
    const sprig = (batch: Batch | Batch[], at: Vec, yaw: number, size: number, paint = 0): void => void this.low.push({ kind: batch === flower || batch === spike ? 'flower' : batch === shroom ? 'shroom' : 'grass', batches: Array.isArray(batch) ? batch : [batch], at, yaw, size, paint });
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
      const [wide, turn, tint, other] = [2.2 + r() * 3.4, r() * 3.14, DRIFTS[Math.floor(r() * DRIFTS.length)], STRAYS[Math.floor(r() * STRAYS.length)]];
      const meadow = (x: number, z: number): boolean => t.at(x, z) > 1.5 && t.slope(x, z) < 0.6 && coldness(x, z) < 0.1 && fireness(x, z) < 0.1 && Math.hypot(x - 128, z - 72) > 42;
      if (!meadow(cx, cz) || !free(cx, cz, 0.5)) continue;
      const spot = (d: number, a: number): [number, number] => {
        const [u, v] = [Math.cos(a) * d * wide, Math.sin(a) * d * wide * 0.55];
        return [cx + u * Math.cos(turn) - v * Math.sin(turn), cz + u * Math.sin(turn) + v * Math.cos(turn)];
      };
      for (let j = 0; j < wide * wide * 3.2 * density; j++) {
        const d = Math.sqrt(r());
        const [x, z] = spot(d, r() * 6.28);
        if (!meadow(x, z) || !free(x, z)) continue;
        const [yaw, size, own] = [r() * 6.28, (1.25 - 0.45 * d) * (0.8 + r() * 0.5), r() < 0.86];
        sprig(own && SPIKES.includes(tint) ? spike : flower, v3(x, t.at(x, z) - 0.03, z), yaw, size, own ? tint : other);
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
      if (Math.hypot(x, z - 7) < 5 || Math.hypot(x, z + 6) < 4 || inGarden(SKY.x + x, SKY.z + z, 0.2)) continue;
      const at = v3(SKY.x + x, SKY.h - 0.02, SKY.z + z);
      if (r() < 0.7) sprig(low.grass, at, a * 3, 0.8 + r() * 0.6);
      else sprig(flower, at, a * 3, 1, STRAYS[Math.floor(r() * STRAYS.length)]);
    }
    const steep = { fern: make('p_fern', false, 55), vine: make('p_vine', false, VINE), vine2: make('p_vine2', false, 70, VINE, 'p_vine'), scree: make('p_scree', false, 60), screedark: make('p_screedark', false, 60), rocksnow: tall.rocksnow };
    const lay = (kind: Exclude<keyof typeof steep, 'vine2'>, at: Vec, q: Quat, size: number): void => {
      steep[kind].add(at, q, size);
      if (kind === 'vine') steep.vine2.add(at, q, size);
    };
    slopes(t, density, free, (kind, at, q, size, yaw) => (kind === 'grass' ? sprig(low.grass, at, yaw, size) : lay(kind, at, q, size)));
    hangings((kind, at, q, size) => (kind === 'fern' || kind === 'vine' ? lay(kind, at, q, size) : void tall[kind].add(at, q, size)));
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
