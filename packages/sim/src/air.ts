import { cargoDef, isCritter, type CargoKind } from './cargo';
import { DIRS } from './grid';
import type { Machine } from './machine';
import { addScaled, clamp, dot, len, scale, smoothstep, sub, v3, type Vec } from './math';
import { LEGS, PLAYER_KG, PLAYER_STAND, type Player, type PlayerInput } from './players';
import { TAUT } from './rope';
import { wind } from './terrain';
import type { World } from './world';

/** Middle of the crater, and how high its hot air reaches, m. */
export const CRATER = { x: 146, z: -86, r: 11, top: 132 } as const;
/** How fast a bean of plain weight sinks under its lantern, m/s. */
const SINK = 1.9;
/** The paper is small, so it takes on only a part of the wind. */
const SAIL = 0.6;
/** Machines further away than this do not stir the air, m. */
const FAR = 45;

/** Air thrown back by a running fan or a burning rocket. */
export interface Jet {
  /** Where it starts, which way it blows, its first speed in m/s and the push it carries, N. */
  at: Vec;
  dir: Vec;
  v: number;
  push: number;
}
const REACH = 30;
/** Half width of a jet some way along, m. */
const girth = (s: number): number => 0.7 + s * 0.16;

/** Every jet that blows right now. */
export function jetsOf(machines: Iterable<Machine>): Jet[] {
  const out: Jet[] = [];
  for (const m of machines)
    for (const p of m.vents) {
      if (p.kind !== 'fan' && p.kind !== 'rocket') continue;
      const k = m.vent(p);
      // A jet leaves against the push it gives.
      if (k > 0.05) out.push({ at: m.posOf(p), dir: scale(m.dirOf(p, DIRS[p.dir]), -1), v: p.kind === 'rocket' ? 26 : 13 * k, push: p.kind === 'rocket' ? 1400 : 125 * k });
    }
  return out;
}
/** How much of a jet is left at a point, 1 in its middle. */
function inside(j: Jet, at: Vec): number {
  const r = sub(at, j.at);
  const s = dot(r, j.dir);
  if (s < 0 || s > REACH) return 0;
  const wide = girth(s);
  return smoothstep(wide * 1.3, wide * 0.4, Math.sqrt(Math.max(0, dot(r, r) - s * s))) * smoothstep(REACH, 24, s);
}
/** Speed of one jet at a point, m/s. */
export const draught = (j: Jet, at: Vec): number => {
  const k = inside(j, at);
  return k && (k * j.v) / (1 + dot(sub(at, j.at), j.dir) / 7);
};
/** Push of a jet that a sheet of some size catches, N. It widens on its way, so more and more of it goes past. */
export const caught = (j: Jet, at: Vec, area: number): number => {
  const k = inside(j, at);
  return k && k * j.push * Math.min(1, area / (Math.PI * girth(dot(sub(at, j.at), j.dir)) ** 2));
};

/** What a shape makes of the wind: its drag times the area it shows, m². */
function drag(kind: CargoKind): number {
  const { shape, r } = cargoDef(kind);
  if (isCritter(kind)) return 0.9 * Math.PI * r * r;
  return shape === 'box' ? 1.05 * 4 * r * r : shape === 'drum' ? 0.9 * 4 * r * r : (shape === 'cage' ? 0.9 : 0.47) * Math.PI * r * r;
}
/** Jets push loose goods along: light ones, round ones and whatever lies on ice. `felt` hears of every thing that is blown at. */
export function stepBlow(w: World, dt: number, felt: (item: number, from: Vec) => void): void {
  if (!w.jets.length) return;
  for (const it of w.items.values()) {
    if (it.held || it.fixed) continue;
    const b = w.itemBody(it.id)!;
    const at = b.translation();
    if (at.y < -0.1) continue;
    // Jets that meet add up by the push they carry, which goes with the square of the speed.
    let sum = v3();
    let from: Vec | undefined;
    for (const j of w.jets) {
      const v = draught(j, at);
      if (v < 1.5 || !reaches(w, j, at, it.id)) continue;
      sum = addScaled(sum, j.dir, v * v);
      from = j.at;
    }
    const l = len(sum);
    if (!from || l < 1) continue;
    felt(it.id, from);
    const dir = scale(sum, 1 / l);
    const rel = Math.max(0, Math.sqrt(l) - dot(b.linvel(), dir));
    const push = 0.6 * drag(it.kind) * rel * rel;
    if (push > b.mass() * 0.1) b.applyImpulse(scale(dir, push * dt), true);
  }
}
/** Nothing solid between a fan and the goods. */
function reaches(w: World, j: Jet, at: Vec, item: number): boolean {
  const from = addScaled(j.at, j.dir, 0.3);
  const way = sub(at, from);
  const l = len(way);
  if (l < 0.3) return true;
  const hit = w.phys.castRay(new w.R.Ray(from, scale(way, 1 / l)), l, true);
  return !hit || w.itemAt(hit.collider.handle) === item || hit.timeOfImpact > l - 0.05;
}

/**
 * Speed of the air at a point: wind, wind pushed up by a slope, hot air over fires, and the jets behind fans.
 * Only light things notice it, which here means a bean under an open lantern.
 */
export function airAt(w: World, at: Vec): Vec {
  const g = wind(at.x, at.y, at.z, w.time, w.sky);
  const out = v3(g.x * SAIL, 0, g.z * SAIL);
  const t = w.terrain;
  const over = at.y - Math.max(0, t.at(at.x, at.z));
  if (over < 40) {
    // Air that meets a hillside has nowhere to go but up it.
    const climb = g.x * (t.at(at.x + 3, at.z) - t.at(at.x - 3, at.z)) + g.z * (t.at(at.x, at.z + 3) - t.at(at.x, at.z - 3));
    out.y += clamp(climb / 6, -0.6, 3.4) * Math.exp(-Math.max(0, over) / 14);
  }
  const d = Math.hypot(at.x - CRATER.x, at.z - CRATER.z);
  const wide = CRATER.r + Math.max(0, at.y - 30) * 0.1;
  if (d < wide && at.y > 10) out.y += 10 * smoothstep(wide, wide * 0.45, d) * smoothstep(CRATER.top, CRATER.top - 30, at.y);
  for (const m of w.machines.values()) {
    if (!m.vents.length || Math.abs(m.con.pos.x - at.x) > FAR || Math.abs(m.con.pos.z - at.z) > FAR) continue;
    for (const p of m.vents) {
      if (p.kind !== 'heater' && p.kind !== 'generator') continue;
      const k = m.vent(p);
      if (k < 0.05) continue;
      // A plume: it widens and slows with height, by the usual one-third power.
      const o = m.posOf(p);
      const up = at.y - o.y;
      if (up < 0 || up > 34) continue;
      const wide = 1 + up * 0.13;
      out.y += (5.4 * Math.cbrt(k) * smoothstep(wide * 1.25, wide * 0.4, Math.hypot(at.x - o.x, at.z - o.z)) * smoothstep(34, 26, up)) / Math.cbrt(1 + up);
    }
  }
  for (const j of w.jets) {
    const v = draught(j, at);
    out.x += j.dir.x * v;
    out.y += j.dir.y * v;
    out.z += j.dir.z * v;
  }
  return out;
}

/** Over a drop deeper than this the lantern opens at once, metres; over less, only after a moment, so that hops stay hops. */
const DEEP = 2.6;
/** What `flown.by` says of a bean that jumped off the dragon. */
export const DRAGON = 'rồng';
/** Holding jump in the air opens the lantern: the bean hangs under it and drifts with the air. */
export function wantsGlide(w: World, p: Player, vy: number): boolean {
  if (!p.input.jump || p.input.roll || p.swim || p.haul || p.rope) return false;
  // A leap off the dragon is a leap first, however long the key is held.
  if (p.glide || vy >= 1 || (p.flown?.by === DRAGON && w.time - p.flown.at < 0.6)) return p.glide;
  const at = p.body.translation();
  // A little aside: a ray right along a seam of the ground, as for one who stands on a full metre, finds nothing.
  const above = (far: number): boolean => !!w.phys.castRay(new w.R.Ray({ x: at.x + 0.013, y: at.y, z: at.z + 0.007 }, { x: 0, y: -1, z: 0 }), far, true, w.R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, p.body);
  // Pressed right over the floor, the key means the next hop.
  if (w.time - p.asked < LEGS.early && above(PLAYER_STAND + 0.1 - vy * LEGS.early)) return false;
  return p.air > 0.3 || !above(DEEP);
}
/** Climb of a lantern on a line for each metre a second of air going past it, and at most, m/s. */
const KITE = 0.6;
const KITE_TOP = 6;
/** New speed of a bean under its lantern, which carries its weight. Heavier loads sink faster, with the square root of the weight. */
export function glide(w: World, p: Player, dir: Vec, drive: number, v: Vec, dt: number): Vec {
  const at = p.body.translation();
  const air = airAt(w, at);
  const heavy = Math.sqrt((PLAYER_KG + w.carryWeight(p)) / PLAYER_KG);
  const speed = (p.input.run ? 9 : 6.8) * (1 + w.lantern * 0.045) * drive;
  const dx = air.x + dir.x * speed - v.x;
  const dz = air.z + dir.z * speed - v.z;
  const l = Math.hypot(dx, dz);
  const step = Math.min(l, 11 * dt);
  // On a line the open lantern is a kite: the faster the air goes past, the harder it lifts.
  const kite = p.leash > TAUT ? Math.min(KITE_TOP, Math.hypot(v.x - air.x, v.z - air.z) * KITE) : 0;
  const up = air.y + kite - SINK * heavy * 0.93 ** w.lantern;
  const k = l > 1e-6 ? step / l : 0;
  return v3(v.x + dx * k, v.y + (up - v.y) * Math.min(1, 4.5 * dt) + 9.81 * dt, v.z + dz * k);
}

/** Centre height of a bean curled up into a ball. */
export const BALL_STAND = 0.4;
const ROLL_TOP = 23;
/** Seconds between two kick-offs. */
const KICK = 0.9;

export const wantsRoll = (p: Player, inp: PlayerInput, glued: boolean): boolean => inp.roll && !p.winds && !p.swim && !p.carry && !p.lift && !p.haul && !p.rope && !glued;

/** A curled bean keeps its speed: slopes drive it, the ground barely slows it, and legs only steer. */
export function roll(w: World, p: Player, dir: Vec, drive: number, v: Vec, floor: { vel: Vec; n: Vec; slick: boolean }, dt: number): Vec {
  let x = v.x - floor.vel.x;
  let z = v.z - floor.vel.z;
  if (p.rollAt < p.curlAt && w.time - p.rollAt > KICK) {
    p.rollAt = w.time;
    const a = drive > 0.1 ? Math.atan2(dir.x, dir.z) : p.face;
    const kick = Math.max(9, Math.hypot(x, z) + 1.5);
    x = Math.sin(a) * kick;
    z = Math.cos(a) * kick;
    w.emit({ t: 'roll', at: p.body.translation() });
  }
  let s = Math.hypot(x, z);
  if (drive > 0.1 && s > 0.2) {
    const now = Math.atan2(x, z);
    let d = Math.atan2(dir.x, dir.z) - now;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    // Against the way it rolls, the feet brake instead.
    if (Math.abs(d) > 2.2) s = Math.max(0, s - 9 * dt);
    else {
      const a = now + clamp(d, -2.6 * dt, 2.6 * dt);
      x = Math.sin(a) * s;
      z = Math.cos(a) * s;
      if (s < 4.5) s += 6 * dt;
    }
  }
  s = Math.min(ROLL_TOP, Math.max(0, s - (floor.slick ? 0.2 : 0.9) * dt));
  const l = Math.hypot(x, z) || 1;
  x = (x / l) * s + floor.n.x * floor.n.y * 9.81 * dt;
  z = (z / l) * s + floor.n.z * floor.n.y * 9.81 * dt;
  bowl(w, p, x, z);
  return v3(x + floor.vel.x, v.y, z + floor.vel.z);
}
/** Ninepins: a fast ball sends the beans in its way flying. */
function bowl(w: World, p: Player, x: number, z: number): void {
  const s = Math.hypot(x, z);
  if (s < 6) return;
  const at = p.body.translation();
  for (const o of w.players.values()) {
    if (o === p || o.seat || o.by || o.flown || w.time < o.freeAt) continue;
    const q = o.body.translation();
    if (len(v3(q.x - at.x, q.y - at.y - 0.2, q.z - at.z)) > 0.95 || (q.x - at.x) * x + (q.z - at.z) * z < 0) continue;
    o.flown = { x: q.x, z: q.z, at: w.time, by: p.name };
    o.freeAt = w.time + 1;
    o.jumpLock = 0.35;
    o.body.setLinvel(v3(x * 0.8, 4 + s * 0.22, z * 0.8), true);
    w.emit({ t: 'toss', at: q });
    w.emit({ t: 'hit', at: q, k: 1 });
  }
}
