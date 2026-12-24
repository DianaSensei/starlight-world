import type { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import type { Material } from '@babylonjs/core/Materials/material';
import type { Scene } from '@babylonjs/core/scene';
import { CELL, coldness, fireness, flowAt, MAP, MAP_D, MAP_W, onCove, qAxis, qMul, qYaw, resourceNodes, v3, type Quat, type Terrain, type Vec } from '@starlight/sim';
import { Batch, type Model } from './kit';
import type { Sight } from './sight';

/*
 * What lies about on the ground of each island. None of it is in anybody's way: it is low, and it leaves out buildings, courts and
 * whatever players have built over. The models are made in tools/art/litter.py.
 */
export interface Bit {
  name: string;
  at: Vec;
  q: Quat;
  size: number;
}
type Clear = (x: number, z: number, m?: number) => boolean;

const VILLAGE = { x: 126, z: 72, r: 44 };
/** How high above the sea the last tide has left its weed. */
const TIDE = [0.36, 0.62] as const;
/** The wind has blown from here for as long as anybody can remember; ridges of snow lie across it. */
const WIND = 0.35;

/** Steepest way up, and the turn that lays a thing on the slope. */
function lie(t: Terrain, x: number, z: number, yaw: number): Quat {
  const dx = (t.at(x + 0.5, z) - t.at(x - 0.5, z)) / 1;
  const dz = (t.at(x, z + 0.5) - t.at(x, z - 0.5)) / 1;
  const l = Math.hypot(dx, dz);
  return l < 0.01 ? qYaw(yaw) : qMul(qAxis(v3(-dz / l, 0, dx / l), Math.atan(l)), qYaw(yaw));
}

/** Everything that lies about, the same every time. `clear`: neither a building nor a court; `open`: a meadow. */
export function strew(...a: Parameters<typeof strewing>): Bit[] {
  const work = strewing(...a);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}
/** The same in small steps, for a page that has pictures to draw in between. */
export function* strewing(t: Terrain, clear: Clear, open: Clear, share = 1): Generator<undefined, Bit[]> {
  const bits: Bit[] = [];
  let s = 90421;
  const r = (a = 0, b = 1): number => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return a + (b - a) * (s / 0x7fffffff);
  };
  // Nothing grows into what is dug.
  const kept: { x: number; z: number; r: number }[] = resourceNodes(t).map((n) => ({ x: n.x, z: n.z, r: 1.3 * n.s }));
  /** Tries `tries` places in a disc, keeps up to `n`, each `own` metres from the others of its size. */
  const scatter = function* (names: readonly string[], n: number, own: number, disc: { x: number; z: number; r: number }, fits: (x: number, z: number, y: number) => boolean, size: readonly [number, number] = [0.8, 1.25], yaw?: () => number): Generator<undefined, void> {
    let left = Math.round(n * share);
    for (let i = 0; i < n * 30 && left > 0; i++) {
      if (i % 60 === 59) yield;
      const a = r(0, Math.PI * 2);
      const d = Math.sqrt(r()) * disc.r;
      const [x, z] = [disc.x + Math.cos(a) * d, disc.z + Math.sin(a) * d];
      const y = t.at(x, z);
      if (!fits(x, z, y) || kept.some((k) => Math.hypot(k.x - x, k.z - z) < Math.max(own, k.r))) continue;
      kept.push({ x, z, r: own });
      bits.push({ name: names[Math.floor(r(0, names.length)) % names.length], at: v3(x, y - 0.01, z), q: lie(t, x, z, yaw ? yaw() : r(0, Math.PI * 2)), size: r(...size) });
      left--;
    }
  };

  // The line of weed: walks over the map and lays a piece wherever a gentle beach has the right height, along the water.
  for (let gz = MAP.z0 + 2; gz < MAP.z0 + MAP_D - 2; gz += 1) {
    yield;
    for (let gx = MAP.x0 + 2; gx < MAP.x0 + MAP_W - 2; gx += 1) {
      const [x, z, k] = [gx + r(), gz + r(), r()];
      const y = t.at(x, z);
      if (y < TIDE[0] || y > TIDE[1] || k > 0.8 * share || t.slope(x, z) > 1.15 || coldness(x, z) > 0.2 || fireness(x, z) > 0.2 || !clear(x, z, 0.6)) continue;
      if (kept.some((q) => Math.hypot(q.x - x, q.z - z) < 1.75)) continue;
      const up = Math.atan2(t.at(x + 0.5, z) - t.at(x - 0.5, z), t.at(x, z + 0.5) - t.at(x, z - 0.5));
      kept.push({ x, z, r: 1.75 });
      bits.push({ name: `d_wrack${Math.floor(r(0, 3)) % 3}`, at: v3(x, y, z), q: lie(t, x, z, up + (r() < 0.5 ? 0 : Math.PI)), size: r(0.85, 1.2) });
    }
  }

  const beach = (lo: number, hi: number, m: number, slope = 0.5) => (x: number, z: number, y: number): boolean => y > lo && y < hi && t.slope(x, z) < slope && clear(x, z, m);
  const rim = (from: number) => (x: number, z: number): boolean => Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > from;
  yield* scatter(['d_wood0', 'd_wood1'], 11, 7, VILLAGE, (x, z, y) => rim(20)(x, z) && beach(0.45, 2.2, 1.4, 1.1)(x, z, y), [0.8, 1.2]);
  yield* scatter(['d_creep0', 'd_creep1'], 34, 1.5, VILLAGE, (x, z, y) => rim(10)(x, z) && beach(1, 4, 0.4)(x, z, y), [0.8, 1.35]);
  yield* scatter(['d_frond0'], 9, 4, VILLAGE, (x, z, y) => rim(12)(x, z) && beach(1, 4, 0.9)(x, z, y), [0.85, 1.1]);
  yield* scatter(['d_dune0', 'd_dune1'], 90, 0.6, VILLAGE, (x, z, y) => rim(13)(x, z) && beach(0.95, 5, 0.1, 0.8)(x, z, y), [0.65, 1.2]);
  yield* scatter(['d_pebble0', 'd_pebble1'], 70, 1, VILLAGE, beach(0.15, 2.2, 0, 1.1), [0.8, 1.5]);

  const forge = { x: 114, z: -58, r: 46 };
  const lava = (lo: number, m: number, slope: number) => (x: number, z: number, y: number): boolean => fireness(x, z) > 0.4 && y > lo && t.slope(x, z) < slope && clear(x, z, m) && (flowAt(x, z)?.off ?? 9) > 2.4;
  yield* scatter(['d_vent0'], 9, 7, forge, (x, z, y) => Math.hypot(x - 108, z + 56) > 7 && lava(3.5, 1.4, 0.4)(x, z, y), [0.85, 1.3]);
  yield* scatter(['d_slab0', 'd_slab1'], 26, 2.2, forge, lava(2, 0.9, 0.7), [0.8, 1.3]);
  yield* scatter(['d_sprout0', 'd_sprout1'], 34, 1.2, forge, lava(1.5, 0.2, 0.6), [0.8, 1.3]);
  yield* scatter(['d_cinder0', 'd_cinder1'], 110, 1.1, forge, lava(0.8, 0.1, 0.8), [0.7, 1.4]);

  const frost = { x: -98, z: -88, r: 46 };
  const snow = (m: number, slope: number) => (x: number, z: number, y: number): boolean => coldness(x, z) > 0.5 && y > 1.4 && t.slope(x, z) < slope && clear(x, z, m);
  yield* scatter(['d_block0'], 3, 9, { ...frost, r: 20 }, snow(1.3, 0.2), [1, 1.15]);
  yield* scatter(['d_balls0'], 5, 6, { ...frost, r: 18 }, snow(0.6, 0.2), [0.95, 1.15]);
  yield* scatter(['d_ridge0', 'd_ridge1'], 46, 2.4, frost, snow(1.1, 0.4), [0.8, 1.6], () => WIND + r(-0.25, 0.25));
  yield* scatter(['d_tussock0', 'd_tussock1'], 64, 1, frost, snow(0.3, 0.6), [0.75, 1.25]);

  const meadow = { x: MAP.x0 + MAP_W / 2, z: MAP.z0 + MAP_D / 2, r: 150 };
  const green = (m: number) => (x: number, z: number, y: number): boolean => y > 1.5 && t.slope(x, z) < 0.45 && coldness(x, z) < 0.1 && fireness(x, z) < 0.1 && Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > VILLAGE.r && !onCove(x, z, 1) && open(x, z, m);
  yield* scatter(['d_stump0'], 16, 6, meadow, green(1.2), [0.85, 1.2]);
  yield* scatter(['d_twig0'], 30, 3, meadow, green(0.8), [0.8, 1.3]);
  return bits;
}

/** Too small to be seen from farther away than this many times their own width. */
const SPECK = 52;
/** Things that stand up enough to throw a shadow worth its price. */
const CASTS = /^d_(wood|vent|slab|balls|block|stump|twig|tussock|dune|frond)/;

/** Is any place covered that is no farther than `wide` from there? Looks at the middle and at rings round it, no wider apart than a floor is. */
export function touches(at: Vec, wide: number, covered: (x: number, z: number) => boolean): boolean {
  if (covered(at.x, at.z)) return true;
  // The very edge of a thing is a leaf or a grain, which may lie against a wall.
  const reach = wide * 0.85;
  const rings = Math.ceil(reach / CELL);
  for (let i = 1; i <= rings; i++) {
    const r = (reach * i) / rings;
    const n = Math.ceil((Math.PI * 2 * r) / CELL);
    for (let k = 0; k < n; k++) if (covered(at.x + r * Math.cos((k / n) * Math.PI * 2), at.z + r * Math.sin((k / n) * Math.PI * 2))) return true;
  }
  return false;
}

export class Litter {
  readonly bits: readonly Bit[];
  private readonly sets = new Map<string, Batch[]>();
  private readonly wide = new Map<string, number>();

  constructor(models: ReadonlyMap<string, Model>, bits: readonly Bit[]) {
    this.bits = bits.filter((b) => models.has(b.name));
  }
  /** Makes what is drawn, one kind of thing after the other. Nothing shows before `clear` has been called. */
  *make(scene: Scene, models: ReadonlyMap<string, Model>, mat: Material, shadow: ShadowGenerator | null, sight: Sight): Generator<undefined, void> {
    for (const name of new Set(this.bits.map((b) => b.name))) {
      const [m, light] = [models.get(name)!, models.get(`${name}.far`)];
      const wide = m.reach ?? m.size;
      this.wide.set(name, wide);
      const last = Math.min(90, Math.max(26, wide * SPECK));
      const near = light ? Math.min(last, Math.max(7, wide * 7)) : last;
      const cast = !!shadow && CASTS.test(name);
      const make = (model: Model, from: number, far: number): Batch => {
        const b = new Batch(scene, model, mat, true, cast ? light : undefined);
        if (cast) shadow.addShadowCaster(b.mesh);
        b.within(sight, cast, true, far, from);
        return b;
      };
      this.sets.set(name, light ? [make(m, 0, near), make(light, near, last)] : [make(m, 0, last)]);
      yield;
    }
  }
  /** Lays everything again except where something is built, under any part of it. */
  clear(covered: (x: number, z: number) => boolean): void {
    for (const set of this.sets.values()) for (const b of set) b.begin();
    for (const p of this.bits) if (!touches(p.at, this.wide.get(p.name)! * p.size, covered)) for (const b of this.sets.get(p.name)!) b.add(p.at, p.q, p.size);
    for (const set of this.sets.values()) for (const b of set) b.end();
  }
  sort(): void {
    for (const set of this.sets.values()) for (const b of set) b.sort();
  }
}
