import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mirror } from '@starlight/net';
import { coldness, fireness, HARBOURS, onIce, PADS, POND, sizeOf, WHEEL_RADIUS, type Terrain, type Vec } from '@starlight/sim';
import { SHAPE, type Print, type Prints } from '../gfx/prints';
import type { Weather } from '../gfx/weather';
import type { Batches } from './batches';

/** Feet and hooves as they are drawn, by model: their shape in the ground, half their length and width, how deep, how high their middle is above the sole, m, and how far apart two prints of one foot are at least. */
const FEET: Readonly<Record<string, readonly [number, number, number, number, number, number]>> = {
  b_foot: [SHAPE.shoe, 0.13, 0.085, 0.85, 0.1, 0.26],
  'b_foot.far': [SHAPE.shoe, 0.13, 0.085, 0.85, 0.1, 0.26],
  c_foot: [SHAPE.bird, 0.075, 0.06, 0.7, 0.05, 0.15],
  c_hoof: [SHAPE.hoof, 0.05, 0.045, 0.7, 0.06, 0.14],
};
const AHEAD = Vector3.Backward();
const WHEELS = ['wheel', 'wheel.far', 'motor', 'motor.far'] as const;
/** Seconds until a print is filled in, on a quiet day; snow and rain are quicker, and so is a gale. */
const LASTS = 260;

/** How well the ground takes a print: snow and sand do, grass and stone do not. */
export function softness(t: Terrain, x: number, z: number, cover: number): number {
  const y = t.at(x, z);
  if (y < 0.35) return 0;
  if (coldness(x, z) > 0.35) return onIce(x, z) ? 0 : 1;
  if (fireness(x, z) > 0.5) return 0.6;
  if (y < 1.5 || Math.hypot(x - 128, z - 72) < 38) return 0.9;
  // Nobody trudges through snow on a swept court.
  return cover > 0.25 && PADS.every((p) => p.id === 'home' || Math.hypot(x - p.x, z - p.z) > p.r) ? cover : 0;
}

/** Tracks somebody left before anybody came: a walk with two feet along a bent line. */
function* walk(pts: readonly (readonly [number, number])[], step: number, make: (x: number, z: number, yaw: number, i: number, side: number) => Print | null): Generator<Print> {
  let i = 0;
  let late = 0;
  for (let k = 0; k + 1 < pts.length; k++) {
    const at = (t: number): [number, number] => {
      const [a, b, c, d] = [pts[Math.max(0, k - 1)], pts[k], pts[k + 1], pts[Math.min(pts.length - 1, k + 2)]];
      const f = (n: 0 | 1): number => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      return [f(0), f(1)];
    };
    const long = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
    let s = late;
    for (; s < long; s += step, i++) {
      const [x, z] = at(s / long);
      const [u, w] = at(Math.min(1, s / long + 0.02));
      const p = make(x, z, Math.atan2(u - x, w - z), i, i % 2 ? 1 : -1);
      if (p) yield p;
    }
    late = s - long;
  }
}
/** The same small number for the same step, every time. */
const jit = (i: number, k: number): number => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v) - 0.5;
};

/** Old tracks on the islands where hardly anybody walks. */
export function* oldTracks(t: Terrain): Generator<Print> {
  const shoes = (way: readonly (readonly [number, number])[], n: number, step = 0.42): Generator<Print> =>
    walk(way, step, (x, z, yaw, i, side) => {
      const o = side * 0.13 + 0.07 * jit(i, n);
      return { shape: SHAPE.shoe, x: x + Math.cos(yaw) * o, z: z - Math.sin(yaw) * o, yaw: yaw + side * 0.12 + 0.2 * jit(i, n + 1), long: 0.13, wide: 0.085, deep: 0.66 + 0.3 * jit(i, n + 2) };
    });
  const paws = (way: readonly (readonly [number, number])[], shape: number, step: number, long: number, wide: number, apart: number): Generator<Print> =>
    walk(way, step, (x, z, yaw, i, side) => ({ shape, x: x + Math.cos(yaw) * side * apart, z: z - Math.sin(yaw) * side * apart, yaw: yaw + 0.3 * jit(i, 4), long, wide, deep: 0.62 }));
  // The people of the snow houses go to their fire, to the board and down to the boat, and back again beside the first line.
  const fire = [-94.2, -90.6] as const;
  const ways: [number, number][][] = [
    [[-98.3, -88.6], [-97, -88.4], [-95.6, -89.4]],
    [[-95.7, -91.6], [-97.2, -89.8], [-98.6, -88.3]],
    [[-88.3, -91.2], [-90, -89.6], [-92.8, -89.9]],
    [[-92.7, -91], [-90.4, -90.4], [-88.5, -91]],
    [[-95.4, -88.9], [-99, -84.5], [-101.6, -81.2], [-103, -80.2]],
    [[-102.4, -79.6], [-99.5, -81.5], [-97.5, -78], [-93.4, -75.6]],
    [[-92, -76], [-88, -80.5], [-88.2, -86], [-88, -90.8]],
    [[-100.4, -87.6], [-104, -90], [-107.6, -90.2], [-108.4, -91.8]],
    [[-94.6, -73.4], [-97, -74.4], [-98, -74.2]],
  ];
  for (const [n, w] of ways.entries()) yield* shoes(w, n * 7);
  // Round and round the fire.
  yield* shoes(Array.from({ length: 12 }, (_, i): [number, number] => [fire[0] + Math.sin(i * 0.571) * (1.75 + 0.2 * jit(i, 9)), fire[1] + Math.cos(i * 0.571) * (1.75 + 0.2 * jit(i, 8))]), 91, 0.36);
  // Two runners of the sledge, down from the hill and round to where it stands now, with whoever pulled it in between.
  const sledge: [number, number][] = [[-82, -100], [-83.6, -92], [-85.4, -84], [-90, -78.5], [-94, -77.6], [-97, -75.4], [-98.2, -73]];
  for (const o of [-0.34, 0.34]) yield* walk(sledge, 0.3, (x, z, yaw) => ({ shape: SHAPE.groove, x: x + Math.cos(yaw) * o, z: z - Math.sin(yaw) * o, yaw, long: 0.24, wide: 0.055, deep: 0.75 }));
  yield* shoes(sledge.slice(0, 6), 51, 0.5);
  // Somebody has skied down between the houses.
  const ski: [number, number][] = [[-110, -104], [-106.4, -98], [-104.6, -92], [-101.6, -86.6], [-96.6, -84.6], [-91, -86.4], [-86.4, -84.2], [-82, -80]];
  for (const o of [-0.13, 0.13]) yield* walk(ski, 0.36, (x, z, yaw) => ({ shape: SHAPE.groove, x: x + Math.cos(yaw) * o, z: z - Math.sin(yaw) * o, yaw, long: 0.28, wide: 0.05, deep: 0.5 }));
  // A fox that looked for scraps, and hares that sat under the trees.
  yield* paws([[-112, -84], [-106, -86.5], [-103.6, -94], [-97, -94.6], [-94.6, -92.4], [-91.4, -95.6], [-86, -97.4], [-80, -94]], SHAPE.paw, 0.3, 0.055, 0.05, 0.04);
  for (const way of [[[-106, -72], [-101, -70.6], [-96, -71.4], [-90, -69], [-84, -70.4]], [[-80, -88], [-82.4, -83], [-79.4, -78], [-84.8, -73.6]], [[-108.6, -78], [-107, -83], [-109.6, -87.6]]] as [number, number][][])
    yield* (function* (): Generator<Print> {
      for (const p of walk(way, 0.62, (x, z, yaw) => ({ shape: SHAPE.shoe, x, z, yaw, long: 0.075, wide: 0.032, deep: 0.62 })))
        for (const [a, b, l] of [[-0.075, 0.1, 1], [0.075, 0.1, 1], [-0.02, -0.08, 0.55], [0.03, -0.17, 0.55]] as const) yield { ...p, x: p.x + Math.cos(p.yaw) * a + Math.sin(p.yaw) * b, z: p.z - Math.sin(p.yaw) * a + Math.cos(p.yaw) * b, long: 0.075 * l, wide: 0.034 * (0.6 + 0.4 * l) };
    })();
  // On the sand gulls have walked about where the water ends, and boats were dragged up beside the quay.
  const quay = HARBOURS.find((h) => h.id === 'village');
  for (let g = 0; g < 7; g++) {
    const a = 0.5 + g * 0.83;
    const way = Array.from({ length: 5 }, (_, i): [number, number] => {
      const d = [128 + Math.sin(a + i * 0.09) * 60, 72 + Math.cos(a + i * 0.09) * 60];
      // Inwards until the ground is above the waves.
      for (let k = 0; k < 90 && t.at(d[0], d[1]) < 0.75 + 0.3 * jit(i, g); k++) (d[0] += (128 - d[0]) * 0.012), (d[1] += (72 - d[1]) * 0.012);
      return [d[0], d[1]];
    });
    yield* paws(way, SHAPE.bird, 0.17, 0.065, 0.055, 0.045);
  }
  if (quay) for (const o of [5.5, 8.2]) yield* walk([[quay.x + quay.dir * 1, quay.z + o], [quay.x + quay.dir * 4, quay.z + o + 0.6], [quay.x + quay.dir * 8, quay.z + o + 0.4]], 0.3, (x, z, yaw) => ({ shape: SHAPE.groove, x, z, yaw, long: 0.24, wide: 0.17, deep: 0.8 }));
}

/** Whatever walks, rolls or falls on soft ground leaves its print there. */
export class PrintView {
  /** Prints made a moment ago, by cells of a quarter of a metre: a foot that stands does not press again and again. */
  private readonly now = new Map<string, { x: number; z: number; shape: number; until: number }[]>();
  /** How fast each player has fallen. */
  private readonly air = new Map<number, number>();
  private sweep = 0;
  /** Where players (their number) and things (minus theirs) last scratched the ice. */
  private readonly cuts = new Map<number, Vec>();

  constructor(private readonly t: Terrain, private readonly map: Prints) {
    for (const p of oldTracks(t)) if (softness(t, p.x, p.z, 0) > 0.5) map.add(p, true);
  }

  private press(p: Print, apart: number, time: number, cover: number): void {
    const soft = softness(this.t, p.x, p.z, cover);
    if (!soft) return;
    const [i, j] = [Math.floor(p.x * 4), Math.floor(p.z * 4)];
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of this.now.get(`${i + a},${j + b}`) ?? []) if (o.shape === p.shape && o.until > time && Math.hypot(o.x - p.x, o.z - p.z) < apart) return;
    const key = `${i},${j}`;
    const cell = this.now.get(key) ?? [];
    cell.push({ x: p.x, z: p.z, shape: p.shape, until: time + 1.6 });
    this.now.set(key, cell);
    this.map.add({ ...p, deep: p.deep * soft });
  }

  /** Ice takes no prints, but whatever slides over it leaves scratches: `apart` from each other, `wide` each. */
  private scratch(id: number, p: Vec, low: number, apart: number, wide: number, deep: number): void {
    const was = this.cuts.get(id);
    if (low > 0.1 || !onIce(p.x, p.z)) return void (was && this.cuts.delete(id));
    const [dx, dz] = was ? [p.x - was.x, p.z - was.z] : [0, 0];
    const far = Math.hypot(dx, dz);
    if (was && far < 0.16) return;
    this.cuts.set(id, { ...p });
    if (!was || far > 2) return;
    const yaw = Math.atan2(dx, dz);
    for (const o of apart ? [apart, -apart] : [0]) this.map.add({ shape: SHAPE.groove, x: p.x - dx / 2 + Math.cos(yaw) * o, z: p.z - dz / 2 - Math.sin(yaw) * o, yaw, long: far / 2 + 0.03, wide, deep });
  }

  draw(b: Batches, m: Mirror, w: Weather, eye: FreeCamera, dt: number, time: number, walk: ReadonlyMap<number, { vy: number }>, steps: readonly { id: number; side: number }[]): void {
    const { t } = this;
    if (time > this.sweep) {
      this.sweep = time + 2;
      for (const [k, c] of this.now) if (c.every((o) => o.until < time)) this.now.delete(k);
    }
    const near = (p: Vec): boolean => Math.hypot(p.x - eye.position.x, p.z - eye.position.z) < 34;
    for (const [name, [shape, long, wide, deep, up, apart]] of Object.entries(FEET))
      for (const f of b.get(name).spots())
        // A shoe presses when it comes down in front, heel first; after that it only rolls over its print.
        if (near(f) && f.y - up * f.k - t.at(f.x, f.z) < 0.035 && (shape !== SHAPE.shoe || f.up.x * Math.sin(f.yaw) + f.up.z * Math.cos(f.yaw) > 0.12))
          this.press({ shape, x: f.x, z: f.z, yaw: f.yaw, long: long * f.k, wide: wide * f.k, deep }, apart * f.k, time, w.cover);
    for (const name of WHEELS)
      for (const f of b.get(name).spots()) {
        // The axle is the y axis of the model: it lies level while the wheel runs.
        const flat = Math.hypot(f.up.x, f.up.z);
        if (near(f) && flat > 0.8 && f.y - WHEEL_RADIUS - t.at(f.x, f.z) < 0.05) this.press({ shape: SHAPE.tyre, x: f.x, z: f.z, yaw: Math.atan2(f.up.z, -f.up.x), long: 0.14, wide: 0.1, deep: 0.85 }, 0.1, time, w.cover);
      }
    for (const p of m.players.values()) {
      const at = p.track.p;
      const s = walk.get(p.id);
      const high = at.y - t.at(at.x, at.z);
      if (near(at)) this.scratch(p.id, at, p.grounded ? high - 0.65 : 9, p.roll ? 0 : 0.11, p.roll ? 0.12 : 0.028, p.roll ? 0.45 : 0.75);
      const fell = this.air.get(p.id) ?? 0;
      this.air.set(p.id, p.grounded ? 0 : Math.min(fell, s?.vy ?? 0));
      if (!s || !near(at) || !p.grounded || p.seated || p.swim || high > 0.75) continue;
      // Whoever comes down hard sinks in.
      if (fell < -6) this.press({ shape: SHAPE.bowl, x: at.x, z: at.z, yaw: 0, long: 0.42, wide: 0.42, deep: Math.min(1, -fell / 14) }, 0.3, time, w.cover);
      if (p.roll) this.press({ shape: SHAPE.bowl, x: at.x, z: at.z, yaw: 0, long: 0.3, wide: 0.3, deep: 0.8 }, 0.12, time, w.cover);
    }
    // Their own feet are not drawn for those who look through their own eyes, nor for friends behind one's back.
    for (const { id, side } of steps) {
      const p = m.players.get(id);
      if (!p || !near(p.track.p) || p.track.p.y - t.at(p.track.p.x, p.track.p.z) > 0.75) continue;
      const at = p.track.p;
      const [sin, cos] = [Math.sin(p.faceNow), Math.cos(p.faceNow)];
      for (const o of side ? [side] : [1, -1]) {
        const ahead = side ? 0.16 : 0;
        this.press({ shape: SHAPE.shoe, x: at.x + cos * o * 0.115 + sin * ahead, z: at.z - sin * o * 0.115 + cos * ahead, yaw: p.faceNow + o * 0.13, long: 0.13, wide: 0.085, deep: 0.85 }, side ? 0.26 : 0.15, time, w.cover);
      }
    }
    for (const i of m.items.values()) {
      if (!i.boxed && near(i.track.p)) this.scratch(-i.id, i.track.p, i.track.p.y - sizeOf(i) - POND.h - 0.06, sizeOf(i) * 0.6, 0.06, 0.5);
      if (i.kind !== 'snow' || i.boxed || !near(i.track.p)) continue;
      const r = sizeOf(i);
      const p = i.track.p;
      if (p.y - r - t.at(p.x, p.z) < 0.06) this.press({ shape: SHAPE.bowl, x: p.x, z: p.z, yaw: 0, long: r * 0.72, wide: r * 0.72, deep: Math.min(1, 0.35 + r) }, r * 0.3, time, w.cover);
    }
    // Wind and what falls fill them in; the few flakes that always fall on the frost island hardly do.
    this.map.run(eye.position, eye.getDirection(AHEAD), dt, LASTS / (1 + 7 * w.snow ** 2 + 4 * w.rain ** 2 + 2 * w.gale));
  }
}
