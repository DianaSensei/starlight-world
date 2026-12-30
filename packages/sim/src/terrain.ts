import { clamp, lerp, noise2, smoothstep } from './math';
import { pondHeight } from './ice';
import type { Climate } from './weather';

/** Map edges, metres. Sea level is y = 0. */
export const MAP = { x0: -170, x1: 190, z0: -180, z1: 130 } as const;
export const MAP_W = MAP.x1 - MAP.x0;
export const MAP_D = MAP.z1 - MAP.z0;
export const SEA_FLOOR = -14;

export type Biome = 'green' | 'snow' | 'fire' | 'sand' | 'sky';

interface Island {
  x: number;
  z: number;
  /** Shore radius. */
  r: number;
  /** Plateau height. */
  h: number;
  /** Width of the shore slope. */
  edge: number;
  biome: Biome;
}

export const ISLANDS: readonly Island[] = [
  { x: -72, z: 40, r: 40, h: 3, edge: 9, biome: 'green' },
  { x: 14, z: 36, r: 44, h: 3, edge: 9, biome: 'green' },
  { x: 24, z: -44, r: 42, h: 5, edge: 10, biome: 'green' },
  { x: 128, z: 72, r: 30, h: 2, edge: 10, biome: 'sand' },
  { x: -104, z: -96, r: 44, h: 4, edge: 8, biome: 'snow' },
  { x: 130, z: -74, r: 46, h: 5, edge: 8, biome: 'fire' },
];

/** Flat, buildable ground. Heights are multiples of the building cell so parts sit flush. */
export interface Pad {
  id: string;
  name: string;
  x: number;
  z: number;
  r: number;
  h: number;
}
export const PADS: readonly Pad[] = [
  { id: 'home', name: 'Bến Xưởng', x: -72, z: 40, r: 24, h: 3 },
  { id: 'market', name: 'Chợ Đêm', x: 14, z: 38, r: 28, h: 3 },
  { id: 'hill', name: 'Đồi Gió', x: 24, z: -62, r: 12, h: 24 },
  { id: 'village', name: 'Làng Chài', x: 126, z: 72, r: 15, h: 2 },
  { id: 'frost', name: 'Đảo Băng', x: -94, z: -84, r: 16, h: 4 },
  { id: 'forge', name: 'Đảo Lửa', x: 108, z: -56, r: 14, h: 5 },
];
export const padById = (id: string): Pad => PADS.find((p) => p.id === id) ?? SKY;

/** The island in the sky: a flat disc, not part of the height map. */
export const SKY: Pad = { id: 'sky', name: 'Đảo Mây', x: -20, z: -128, r: 19, h: 46 };
/** Canal between the workshop and the market. */
export const CANAL = { x0: -33, x1: -27, z0: -10, z1: 90 } as const;

/** Rises of the sea floor where things grow: middle, foot and height of the top. */
export interface Reef {
  id: 'coral' | 'kelp' | 'vents' | 'wreck';
  name: string;
  x: number;
  z: number;
  r: number;
  top: number;
}
export const REEFS: readonly Reef[] = [
  { id: 'coral', name: 'Rạn San Hô', x: 80, z: 24, r: 23, top: -5 },
  { id: 'kelp', name: 'Rừng Rong', x: 36, z: 104, r: 21, top: -8 },
  { id: 'vents', name: 'Suối Bọt', x: 82, z: -30, r: 18, top: -8.5 },
  { id: 'wreck', name: 'Ghe Chìm', x: -36, z: -32, r: 19, top: -10.6 },
];
function reefHeight(h: number, x: number, z: number): number {
  for (const s of REEFS) {
    const d = Math.hypot(x - s.x, z - s.z);
    if (d > s.r * 1.3) continue;
    const t = smoothstep(s.r, s.r * 0.3, d * (1 + 0.24 * noise2(x * 0.09, z * 0.09, 13)));
    // Knolls with sandy lanes between them.
    if (t > 0) h = Math.max(h, lerp(h, s.top + 1.7 * noise2(x * 0.16, z * 0.16, 11), t));
  }
  return h;
}

/** Where the banks of the canal come down to the water. */
export const SLIPS = [30, 51.5] as const;

/** A speck of land out at sea: rock all round but for one tongue of sand, where boats run aground softly and swimmers walk out. Or nothing but sand. */
export interface Islet {
  id: 'light' | 'dune';
  name: string;
  x: number;
  z: number;
  /** Radius of its level top, and how high that is, m. */
  r: number;
  h: number;
  /** Way out to sea over the sand. */
  out: { x: number; z: number };
  /** So many times as long, from west to east, as it is wide. */
  long?: number;
  /** Sand all the way round, falling by so much with every metre. */
  sand?: number;
}
export const ISLETS: readonly Islet[] = [
  { id: 'light', name: 'Hòn Hải Đăng', x: -66, z: -38, r: 5.5, h: 3, out: { x: 0, z: 1 } },
  { id: 'dune', name: 'Cồn Rùa', x: -28, z: 103, r: 3, h: 1.5, out: { x: 0, z: 1 }, long: 1.45, sand: 0.19 },
];
export const isletById = (id: Islet['id']): Islet => ISLETS.find((s) => s.id === id)!;
/** How far the ground falls with every metre from the top outwards: over the sand, over the rocks, and once it is deep. */
const SANDY = 0.3;
const ROCKY = 1.35;
const DROP = 3;
function isletHeight(h: number, x: number, z: number): number {
  for (const s of ISLETS) {
    const [dx, dz] = [(x - s.x) / (s.long ?? 1), z - s.z];
    const d = Math.hypot(dx, dz);
    if (d > s.r + 26) continue;
    const front = d > 0.01 ? (dx * s.out.x + dz * s.out.z) / d : 1;
    const fall = s.sand ?? lerp(ROCKY, SANDY, smoothstep(0.45, 0.8, front));
    const top = s.h - Math.max(0, d * (1 + 0.12 * noise2(x * 0.13, z * 0.13, 41)) - s.r) * fall;
    // A flat beach would reach across half the bay: it ends where a boat floats.
    const [low, drop] = s.sand ? [-1.4, 7] : [-2.6, DROP];
    h = Math.max(h, top > low ? top : low + (top - low) * drop);
  }
  return h;
}

/** Shallow enough for foundation piles to carry a bridge deck. */
const CANAL_BED = -3.2;

/** A boat basin: a low quay, a ramp up to the island and one gentle bank to walk out of the water. */
export interface Harbour {
  id: string;
  /** Edge of the quay; the basin lies on the `dir` side of it. */
  x: number;
  z: number;
  dir: 1 | -1;
  /** Height of the island behind the quay and length of the ramp to it. */
  top: number;
  ramp: number;
}
export const QUAY_H = 1;
export const HARBOURS: readonly Harbour[] = [
  { id: 'market', x: 50, z: 50, dir: 1, top: 3, ramp: 5 },
  { id: 'village', x: 106, z: 71, dir: -1, top: 2, ramp: 3 },
  { id: 'forge', x: 94, z: -53, dir: -1, top: 5, ramp: 9 },
];
function harbourHeight(h: number, x: number, z: number): number {
  for (const b of HARBOURS) {
    const out = (x - b.x) * b.dir;
    const c = z - b.z;
    if (out > 34 || out < -6 - b.ramp || Math.abs(c) > 14) continue;
    if (out <= 0) {
      const shelf = lerp(QUAY_H, b.top, clamp((-out - 6) / b.ramp, 0, 1));
      h = lerp(h, shelf, smoothstep(7, 6, Math.abs(c)));
    } else h = lerp(h, Math.min(h, CANAL_BED), c < 0 ? smoothstep(7, 6, -c) : smoothstep(14, 6, c));
  }
  return h;
}

/** A little beach in the rocky coast: a sandy ramp out of the water for whoever fell in, wide enough for a cart. */
export interface Cove {
  /** Where the sand meets the water. */
  x: number;
  z: number;
  /** Way out to sea. */
  out: { x: number; z: number };
  /** Height of the land behind it. */
  top: number;
}
export const COVE_W = 5;
const COVE_RISE = 0.36;
export const COVES: readonly Cove[] = ([[-80, 1, 258, 3], [-89, 79, 114, 3], [46, 4, 315, 3], [59, -21, 33, 5], [-7, -13, 135, 5], [-130, -64, 129, 4], [-83, -132, 300, 4], [159, -42, 48, 5], [98, -109, 228, 5]] as const).map(([x, z, deg, top]) => ({ x, z, out: { x: Math.cos((deg * Math.PI) / 180), z: Math.sin((deg * Math.PI) / 180) }, top }));
/** Where a point lies from a cove: metres out to sea, and to the side. */
export const inCove = (c: Cove, x: number, z: number): [out: number, side: number] => [(x - c.x) * c.out.x + (z - c.z) * c.out.z, (z - c.z) * c.out.x - (x - c.x) * c.out.z];
/** Is this on the ramp of a cove, or within a margin of it? */
export const onCove = (x: number, z: number, m = 0): boolean =>
  COVES.some((c) => {
    if (Math.abs(x - c.x) > 24 || Math.abs(z - c.z) > 24) return false;
    const [out, side] = inCove(c, x, z);
    return Math.abs(side) < COVE_W + m && out > -c.top / COVE_RISE - m && out < 13 + m;
  });
function coveHeight(h: number, x: number, z: number): number {
  for (const c of COVES) {
    if (Math.abs(x - c.x) > 24 || Math.abs(z - c.z) > 24) continue;
    const [out, side] = inCove(c, x, z);
    if (out > 17 || Math.abs(side) > 13) continue;
    // Not quite straight at the sides, and wider at the water than at the top.
    const wide = COVE_W + 1.3 * noise2(x * 0.21, z * 0.21, 31) + clamp(out * 0.12, -0.9, 1.2);
    const k = smoothstep(wide + 3.4, wide, Math.abs(side)) * smoothstep(17, 11, out);
    if (k <= 0) continue;
    const ramp = 0.1 - out * COVE_RISE;
    // Cut into the land behind, laid on the bed in front.
    h = lerp(h, out < -2 ? Math.min(h, ramp) : out > 6 ? Math.max(h, ramp) : ramp, k);
  }
  return h;
}

/** The festival ground beside the market: a level court, its long side along the ring of stalls and open towards it. */
export const FAIR = { x: -6, z: 11.4, hx: 12, hz: 8, h: 3, yaw: Math.atan2(0.6, 0.8) } as const;
/** A place on it, `a` metres along its long side and `b` towards the market. */
export const fairAt = (a: number, b: number): { x: number; z: number } => ({ x: FAIR.x + 0.8 * a + 0.6 * b, z: FAIR.z - 0.6 * a + 0.8 * b });
/** The same the other way round. */
export const fairOn = (x: number, z: number): { a: number; b: number } => ({ a: 0.8 * (x - FAIR.x) - 0.6 * (z - FAIR.z), b: 0.6 * (x - FAIR.x) + 0.8 * (z - FAIR.z) });
/** How far a point lies outside of it, metres; below zero inside. */
export function offFair(x: number, z: number): number {
  const { a, b } = fairOn(x, z);
  const [p, q] = [Math.abs(a) - FAIR.hx, Math.abs(b) - FAIR.hz];
  return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(0, Math.max(p, q));
}
/** Is this on the festival ground, or within a margin of it? */
export const inFair = (x: number, z: number, m = 0): boolean => offFair(x, z) < m;

/** Middle of the road from the market up Wind hill: it winds, and comes straight through the market gate. */
export const roadX = (z: number): number => 22 + 2 * Math.sin(z * 0.08) * smoothstep(13, -3, z);

/** Exact ground height; the grid in `Terrain` samples this. Without `pond` it is the land as it was when the rocks were laid out: no pond, and no islets. */
export function rawHeight(x: number, z: number, pond = true): number {
  let h = SEA_FLOOR + 2 * noise2(x * 0.03, z * 0.03, 5);
  for (const s of ISLANDS) {
    const wob = 1 + 0.1 * noise2(x * 0.045, z * 0.045, 3);
    const d = Math.hypot(x - s.x, z - s.z) * wob;
    const t = smoothstep(s.r + s.edge, s.r - s.edge * 0.4, d);
    if (t > 0) h = Math.max(h, lerp(SEA_FLOOR, s.h, t));
  }
  if (h < -4) h = reefHeight(h, x, z);
  if (pond) h = isletHeight(h, x, z);
  if (h > 0.5) h += 0.35 * noise2(x * 0.12, z * 0.12, 9) * smoothstep(0.5, 2.5, h);
  // Wind hill, with a road that climbs its south side.
  const hd = Math.hypot(x - 24, z + 62);
  h += 20 * smoothstep(38, 9, hd) * smoothstep(0, 3, h);
  // Volcano.
  const vd = Math.hypot(x - 146, z + 86);
  if (vd < 34) h += 34 * smoothstep(32, 5, vd) - 14 * smoothstep(8, 2, vd);
  // Snow peaks behind the frost pad.
  const sd = Math.hypot(x + 122, z + 112);
  h += 20 * smoothstep(24, 2, sd) + 9 * smoothstep(14, 1, Math.hypot(x + 128, z + 84));
  // Land bridge between the market and the hill.
  const road = smoothstep(9, 4, Math.abs(x - roadX(z)));
  if (road > 0 && z < 14 && z > -62) {
    const target = lerp(3, 24, clamp((-2 - z) / 46, 0, 1));
    h = lerp(h, target, road);
  }
  // Canal: a clean channel through the land.
  if (z > CANAL.z0 && z < CANAL.z1) {
    const c = smoothstep(3, 2, Math.abs(x - (CANAL.x0 + CANAL.x1) / 2));
    const left = smoothstep(-62, -40, x) * smoothstep(-32.4, -33, x);
    const right = smoothstep(-27.6, -27, x) * smoothstep(2, -12, x);
    const banks = Math.max(left, right) * smoothstep(15, 8, Math.abs(z - 40));
    h = lerp(h, 3, banks);
    h = lerp(h, Math.min(h, CANAL_BED), c);
    // Slipways on both banks, so a bean that fell in can walk out.
    const slip = Math.max(...SLIPS.map((s) => smoothstep(4, 2.5, Math.abs(z - s))));
    const out = Math.abs(x + 30) - 2.5;
    if (slip > 0 && out > 0 && out < 8) h = lerp(h, Math.min(h, lerp(-0.9, 3, clamp(out / 6.5, 0, 1))), slip);
  }
  h = coveHeight(h, x, z);
  for (const p of PADS) {
    const d = Math.hypot(x - p.x, z - p.z);
    const t = smoothstep(p.r + (p.id === 'hill' ? 3 : 6), p.r, d);
    if (t > 0) h = lerp(h, p.h, t);
  }
  if (Math.abs(x - FAIR.x) < 20 && Math.abs(z - FAIR.z) < 20) h = lerp(h, FAIR.h, smoothstep(4.4, 1.5, offFair(x, z)));
  return harbourHeight(pond ? pondHeight(h, x, z) : h, x, z);
}

/** Height samples on a 1 m grid, shared by physics, rules and the picture. */
export class Terrain {
  readonly w = MAP_W + 1;
  readonly d = MAP_D + 1;
  readonly heights = new Float32Array((MAP_W + 1) * (MAP_D + 1));

  constructor() {
    for (let j = 0; j < this.d; j++)
      for (let i = 0; i < this.w; i++) this.heights[j * this.w + i] = rawHeight(MAP.x0 + i, MAP.z0 + j);
  }

  /** Ground height of the height map (sea floor included), without the sky island. */
  at(x: number, z: number): number {
    const fx = clamp(x - MAP.x0, 0, MAP_W - 1e-3);
    const fz = clamp(z - MAP.z0, 0, MAP_D - 1e-3);
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const a = this.heights[j * this.w + i];
    const b = this.heights[j * this.w + i + 1];
    const c = this.heights[(j + 1) * this.w + i];
    const e = this.heights[(j + 1) * this.w + i + 1];
    // Same diagonal as the physics height field.
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : e + (c - e) * (1 - u) + (b - e) * (1 - v);
  }

  /** Highest solid ground at or below `y` (sky island included). */
  ground(x: number, y: number, z: number): number {
    if (y > SKY.h - 6 && Math.hypot(x - SKY.x, z - SKY.z) < SKY.r) return SKY.h;
    return this.at(x, z);
  }

  slope(x: number, z: number): number {
    return Math.hypot(this.at(x + 1, z) - this.at(x - 1, z), this.at(x, z + 1) - this.at(x, z - 1)) / 2;
  }
}

/** How much of each climate reaches a point, 0..1. */
export const coldness = (x: number, z: number): number => smoothstep(66, 38, Math.hypot(x + 104, z + 96));
export const fireness = (x: number, z: number): number => smoothstep(66, 40, Math.hypot(x - 130, z + 74));

/** The islands share one grid of current. Its cable does not reach the islets: there everybody makes their own. */
export const onGrid = (x: number, z: number): boolean => ISLETS.every((s) => Math.hypot(x - s.x, z - s.z) > s.r + 16);

/** Share of open water around a point: 0 ashore, 1 well clear of every beach. */
export function openSea(x: number, z: number): number {
  let d = 99;
  for (const s of ISLANDS) d = Math.min(d, Math.hypot(x - s.x, z - s.z) - s.r);
  return smoothstep(-6, 14, d);
}
/** The wind turns right round morning and evening, as by any coast: this is 0 by day and 1 at night. */
export function nightWind(hour: number): number {
  return hour > 12 ? smoothstep(18.5, 20.5, hour) : smoothstep(7.5, 5.5, hour);
}
/** Wind velocity, m/s. Stronger with height, on the hill, out at sea and in bad weather. */
export function wind(x: number, y: number, z: number, t: number, c: Pick<Climate, 'gale'>): { x: number; z: number; speed: number } {
  const gust = 1 + 0.25 * Math.sin(t * 0.21) + 0.15 * Math.sin(t * 0.67 + 1.3) + 0.2 * c.gale * Math.sin(t * 1.37 + 0.4);
  const hill = smoothstep(45, 10, Math.hypot(x - 24, z + 62));
  // Nothing slows it down over open water, which matters most close to the waves.
  const sea = y < 18 ? 4.6 * openSea(x, z) * smoothstep(18, 8, y) : 0;
  const speed = (1.6 + 0.11 * Math.max(0, Math.min(60, y)) + 2.4 * hill + sea + 2.4 * c.gale) * (1 + 0.45 * c.gale) * gust;
  const a = 0.6 + 0.5 * Math.sin(t * 0.013) + Math.PI * nightWind(hourAt(t));
  return { x: Math.cos(a) * speed, z: Math.sin(a) * speed, speed };
}

/** What a wind turbine gives there and then, W: with the third power of the wind. */
export function turbineWatts(p: { x: number; y: number; z: number }, t: number, c: Pick<Climate, 'gale'>): number {
  const { speed } = wind(p.x, p.y, p.z, t, c);
  return Math.min(900, 0.75 * speed * speed * speed);
}

/** One game day lasts 24 real minutes, so slow things (cooking, melting, sunshine) run 60 times faster than real ones. */
export const SLOW_CLOCK = 60;
export const DAY_SECONDS = 1440;
export const START_HOUR = 17.2;
export const hourAt = (t: number): number => (((START_HOUR + (t / DAY_SECONDS) * 24) % 24) + 24) % 24;
/** Sun height as a fraction of noon, 0 at night. */
export const sunlight = (hour: number): number => Math.max(0, Math.sin(((hour - 5.5) / 13) * Math.PI)) * (hour > 5.5 && hour < 18.5 ? 1 : 0);

/** Places that yield raw material when worked with bare hands or a drill. */
export interface NodeSpec {
  mat: 'bamboo' | 'wood' | 'stone' | 'ironore' | 'copperore' | 'sand' | 'latex' | 'sulfur' | 'limestone' | 'ice' | 'rice' | 'beans' | 'tea' | 'chili' | 'coconut';
  x: number;
  z: number;
  count: number;
  spread: number;
}
export const NODES: readonly NodeSpec[] = [
  { mat: 'bamboo', x: -99, z: 52, count: 9, spread: 9 },
  { mat: 'wood', x: -92, z: 18, count: 8, spread: 10 },
  { mat: 'stone', x: -64, z: 73, count: 6, spread: 8 },
  { mat: 'sand', x: -46, z: 66, count: 4, spread: 5 },
  { mat: 'ironore', x: 47, z: 26, count: 6, spread: 7 },
  { mat: 'latex', x: 0, z: 69, count: 7, spread: 8 },
  { mat: 'limestone', x: 28, z: 70, count: 4, spread: 6 },
  { mat: 'copperore', x: 48, z: -40, count: 6, spread: 8 },
  { mat: 'bamboo', x: 0, z: -34, count: 6, spread: 8 },
  { mat: 'wood', x: 132, z: 92, count: 6, spread: 7 },
  { mat: 'sand', x: 108, z: 62, count: 4, spread: 6 },
  { mat: 'ice', x: -112, z: -66, count: 8, spread: 9 },
  { mat: 'ironore', x: -76, z: -106, count: 4, spread: 7 },
  { mat: 'sulfur', x: 124, z: -98, count: 6, spread: 8 },
  { mat: 'ironore', x: 122, z: -44, count: 5, spread: 6 },
  { mat: 'copperore', x: 100, z: -80, count: 5, spread: 7 },
  // Newer kinds go last: saves remember nodes by number.
  { mat: 'rice', x: -56, z: 12, count: 7, spread: 6 },
  { mat: 'beans', x: -96, z: 58, count: 6, spread: 6 },
  { mat: 'tea', x: 41, z: -17, count: 8, spread: 7 },
  { mat: 'chili', x: 140, z: 62, count: 6, spread: 7 },
  { mat: 'coconut', x: 148, z: 78, count: 6, spread: 6 },
];
export interface ResourceNode {
  id: number;
  mat: NodeSpec['mat'];
  x: number;
  y: number;
  z: number;
  /** Size factor for the picture. */
  s: number;
}
/** What stands in the way of a bean there: a trunk, or a ball half in the ground. */
export function girth(n: ResourceNode): { r: number; tall: boolean } {
  const tall = n.mat === 'bamboo' || n.mat === 'wood' || n.mat === 'latex';
  return { r: n.mat === 'bamboo' ? 0.35 : tall ? 0.4 : 0.7 * n.s, tall };
}
export function resourceNodes(t: Terrain): ResourceNode[] {
  const out: ResourceNode[] = [];
  let id = 1;
  for (const n of NODES) {
    for (let i = 0; i < n.count; i++) {
      for (let k = 0; k < 12; k++) {
        const a = (i / n.count) * Math.PI * 2 + k * 1.7 + n.x;
        const r = n.spread * Math.sqrt((((i * 7 + k * 3) % 11) + 1) / 11);
        const x = n.x + Math.cos(a) * r;
        const z = n.z + Math.sin(a) * r;
        const y = t.at(x, z);
        if (y < 0.8 || t.slope(x, z) > 0.9) continue;
        if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 1.9)) continue;
        out.push({ id: id++, mat: n.mat, x, y, z, s: 0.85 + 0.35 * (((i * 13 + k) % 7) / 7) });
        break;
      }
    }
  }
  return out;
}
