import type { ConView, Mirror, PlayerView } from '@starlight/net';
import { cragAt, cragR, DIRS, girth, PLAYER_RADIUS, PLAYER_STAND, rotate, sizeOf, STEP_UP, v3, weightOf, type Building, type Part, type Terrain, type Vec } from '@starlight/sim';
import { pickPart, type Around } from './pick';

/** Something in the way: how far off, m, and which way it pushes back, along the ground. */
export interface Bump {
  d: number;
  n: Vec;
  /** It stands there for good, and upright: legs go round it. */
  still?: boolean;
}
/** What feet stand on: how high, and which part of what machine. */
export interface Floor {
  y: number;
  on?: { con: ConView; part: Part };
}

/** Heavier goods stop a bean, kg. Friends are lighter: they give way, and where the news has them is where they were. */
const STOPS = 20;
/** So high above the feet the round body of a bean begins, m. */
const BELLY = 0.29;
/** The round end of the body has its middle so high above the feet, m. */
const ROUND = 0.55;
/** A rock that is touched from as high as that carries a bean over it: how much of the push goes up. From lower down it is a wall. */
const CLIMBS = 0.55;
/** So wide the feet feel for the floor, m. */
const FEELS = 0.18;
/** Heights above the feet at which the body meets something built, m. */
const CHEST = [STEP_UP + 0.08, 1];
const DOWN = v3(0, -1, 0);
const UP = v3(0, 1, 0);
/** The middle of a rock lies so high above the ground, m. */
const LIES = 0.25;
/** Ground that rises more than this a metre does not carry a bean. */
const STEEPEST = 1.5;

/** A round thing in the way of the middle of a bean. */
function ring(from: Vec, dir: Vec, max: number, c: { x: number; z: number }, r: number): Bump | null {
  const [x, z] = [from.x - c.x, from.z - c.z];
  const along = x * dir.x + z * dir.z;
  const rest = x * x + z * z - r * r;
  if (along >= 0) return null;
  if (rest <= 0) {
    // Along its side is not into it, and there is always a little of the bean in it.
    if (along > -r * 0.1) return null;
    const l = Math.hypot(x, z) || 1;
    return { d: 0, n: v3(x / l, 0, z / l) };
  }
  const q = along * along - rest;
  const d = -along - Math.sqrt(Math.max(0, q));
  return q <= 0 || d > max ? null : { d, n: v3((x + dir.x * d) / r, 0, (z + dir.z * d) / r) };
}
/** The same for a house, a stall, a fence. */
function box(from: Vec, dir: Vec, max: number, b: Building, wide: number): Bump | null {
  const [c, s] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  const [rx, rz] = [from.x - b.x, from.z - b.z];
  const at = [rx * c - rz * s, rx * s + rz * c];
  const go = [dir.x * c - dir.z * s, dir.x * s + dir.z * c];
  const half = [b.half![0] + wide, b.half![2] + wide];
  let [near, far, side] = [-Infinity, Infinity, 0];
  for (const i of [0, 1]) {
    if (Math.abs(go[i]) < 1e-6) {
      if (Math.abs(at[i]) >= half[i]) return null;
      continue;
    }
    const t = (-Math.sign(go[i]) * half[i] - at[i]) / go[i];
    if (t > near) [near, side] = [t, i];
    far = Math.min(far, (Math.sign(go[i]) * half[i] - at[i]) / go[i]);
  }
  // Whoever has its shoulder in it already may go out again.
  if (near >= far || far <= 0 || near > max || near < -PLAYER_RADIUS) return null;
  const n = -Math.sign(go[side]);
  return { d: Math.max(0, near), n: side ? v3(n * s, 0, n * c) : v3(n * c, 0, -n * s) };
}

/** Ground too steep for feet, that rises in front of them. */
function cliff(t: Terrain, from: Vec, dir: Vec, max: number): Bump | null {
  const [x, z] = [from.x + dir.x * max, from.z + dir.z * max];
  if (t.at(x, z) < from.y + max * STEEPEST) return null;
  const [gx, gz] = [t.at(x + 0.25, z) - t.at(x - 0.25, z), t.at(x, z + 0.25) - t.at(x, z - 0.25)];
  const l = Math.hypot(gx, gz);
  return l / 0.5 < STEEPEST || gx * dir.x + gz * dir.z <= 0 ? null : { d: 0, n: v3(-gx / l, 0, -gz / l) };
}

/** The first thing a bean bumps into that way within `max` metres. `from`: its feet; what they step over does not count. `wide`: how far it reaches to every side. */
export function bump(m: Mirror, terrain: Terrain, around: Around, from: Vec, dir: Vec, max: number, p: PlayerView, wide = PLAYER_RADIUS): Bump | null {
  let best: Bump | null = cliff(terrain, from, dir, max);
  const take = (h: Bump | null): void => {
    if (h && h.d < (best?.d ?? max)) best = h;
  };
  const stays = (h: Bump | null): void => take(h && { ...h, still: true });
  /** Whether something from one height to another is in the way of the body. */
  const level = (low: number, high: number, foot = from.y + STEP_UP): boolean => high > foot && low < from.y + PLAYER_STAND * 2;
  const near = (q: { x: number; z: number }, r: number): boolean => Math.abs(q.x - from.x) + Math.abs(q.z - from.z) < max + r;
  for (const b of around.buildings) {
    if (!b.half || !near(b, b.half[0] + b.half[2] + 1) || !level(b.y, b.y + b.half[1] * 2)) continue;
    stays(b.round ? ring(from, dir, max, b, b.half[0] + wide) : box(from, dir, max, b, wide));
  }
  const ball = (c: Vec, r: number, foot?: number): void => {
    const up = Math.max(0, Math.abs(c.y - from.y - PLAYER_STAND) - 0.2);
    if (up < r && level(c.y - r, c.y + r, foot)) take(ring(from, dir, max, c, Math.sqrt(r * r - up * up) + wide));
  };
  const rock = (c: Vec, r: number): void => {
    const up = (from.y + ROUND - c.y) / (r + PLAYER_RADIUS);
    if (up < CLIMBS) stays(ring(from, dir, max, c, r * Math.sqrt(1 - Math.min(1, Math.max(0, up, -up)) ** 2) + wide));
  };
  for (const n of around.nodes) {
    if (!near(n, 2.5)) continue;
    const { r, tall } = girth(n);
    if (!tall) rock(v3(n.x, n.y + LIES, n.z), r);
    else if (level(n.y, n.y + 3)) stays(ring(from, dir, max, n, r + wide));
  }
  for (const c of around.crags) if (near(c, cragR(c) * 1.5 + 1)) rock(cragAt(c), cragR(c));
  // Goods and pigs are lower than a step, yet no foot steps over them: the body runs into them, unless it is up there already.
  const belly = Math.max(from.y, p.track.p.y - PLAYER_STAND) + BELLY;
  for (const i of around.items) if (i.id !== p.carry && !i.boxed && near(i.track.p, 2) && weightOf(i) > STOPS && !m.taken(i.id)) ball(i.track.p, sizeOf(i), belly);
  // Whoever looks for a way through minds its shoulders as well.
  for (const s of wide < PLAYER_RADIUS ? [0, wide, -wide] : [0]) for (const h of CHEST) {
    const out = s ? 0 : wide;
    const hit = pickPart(around.cons, v3(from.x + dir.z * s, from.y + h, from.z - dir.x * s), dir, 0, max + out);
    const body = hit && hit.con.bodies.get(hit.part.g);
    if (!hit || !body) continue;
    const n = rotate(body.q, DIRS[hit.face]);
    const flat = Math.hypot(n.x, n.z);
    if (flat > 0.3) take({ d: Math.max(0, hit.d - out), n: v3(n.x / flat, 0, n.z / flat), still: !hit.con.live });
  }
  return best;
}

/** What a foot comes down on under a place, `down` metres below it at most. `steep`: how much of the push of a rock has to go up there. */
export function floorAt(terrain: Terrain, around: Around, from: Vec, down: number, steep = CLIMBS): Floor | null {
  let y = terrain.ground(from.x, from.y, from.z);
  let on: Floor['on'];
  const rock = (c: { x: number; z: number }, mid: number, r: number): void => {
    const R = r + FEELS;
    const up = Math.sqrt(Math.max(0, 1 - ((c.x - from.x) ** 2 + (c.z - from.z) ** 2) / (R * R)));
    const top = mid + up * R - FEELS;
    if (up > steep && top > y && top < from.y) y = top;
  };
  for (const n of around.nodes) {
    if (Math.abs(n.x - from.x) + Math.abs(n.z - from.z) > 1.5) continue;
    const { r, tall } = girth(n);
    if (!tall) rock(n, n.y + LIES, r);
  }
  for (const c of around.crags) if (Math.abs(c.x - from.x) + Math.abs(c.z - from.z) < cragR(c) * 1.5) rock(c, c.y, cragR(c));
  for (const b of around.buildings) {
    const top = b.half ? b.y + b.half[1] * 2 : -Infinity;
    if (!b.half || top > from.y || top < y || Math.abs(b.x - from.x) + Math.abs(b.z - from.z) > b.half[0] + b.half[2]) continue;
    const [c, s] = [Math.cos(b.yaw), Math.sin(b.yaw)];
    const [rx, rz] = [from.x - b.x, from.z - b.z];
    if (b.round ? Math.hypot(rx, rz) < b.half[0] : Math.abs(rx * c - rz * s) < b.half[0] && Math.abs(rx * s + rz * c) < b.half[2]) y = top;
  }
  const hit = pickPart(around.cons, from, DOWN, 0, down);
  if (hit && from.y - hit.d > y) [y, on] = [from.y - hit.d, { con: hit.con, part: hit.part }];
  return from.y - y > down || y > from.y ? null : { y, on };
}

/** Whether something built stands right on a floor, up to a height: seen from inside a wall the top of each block of it would be one. */
export function covered(around: Around, x: number, z: number, f: Floor, up: number): boolean {
  return !!f.on && !!pickPart(around.cons, v3(x, f.y - 0.05, z), UP, 0, up - f.y + 0.05);
}
