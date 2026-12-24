import { lionOf } from './lion';
import { fairOf } from './fair';
import type { Game } from './game';
import { clamp, dist, smoothstep, v3, type Vec } from './math';
import { PLAYER_STAND, type Player } from './players';
import { DAY_SECONDS, fairAt, fairOn, wind } from './terrain';
import type { Pt } from './ways';
import { placeOf } from './tug';
import { dayAt, wetHours, type Climate, type SkyWish } from './weather';
import type { World } from './world';

/*
 * The lantern walk of the autumn festival. Twice in an evening nine children walk in a line from the festival ground round the
 * old tree of the market and back to the sea, each with a paper lantern. Where they are follows from the clock.
 * Whoever walks along gets a lantern as well. Its candle does not like wind, no matter whether the air moves or the bean does:
 * behind somebody's back it is safe, and a flame that has gone out comes back from any other.
 * By the sea every candle that still burns is set on the water in a paper flower, and the land breeze takes it out.
 */

/** Children in the line, metres from one to the next, and how fast they walk, m/s. */
export const WALKERS = 9;
const GAP = 1.15;
const PACE = 1.35;
/** They leave faster than they came. */
const AWAY = 2.6;
/** Hours at which the line sets off. */
const HOURS = [17.9, 20.45] as const;
/** They stand ready this long before, and stay by the water, s. */
export const READY = 22;
export const SHORE = 28;

const on = (a: number, b: number): Pt => fairAt(a, b);
/** The way: along the ground, through the market round the old tree, back between the stalls and to the edge above the sea. */
const WAY: readonly Pt[] = [
  on(-9.5, 5.2), on(-4, 5), on(0, 5.4), on(1, 8.5), { x: 1.2, z: 24 }, { x: 4, z: 28.5 }, { x: 3.7, z: 33.4 }, { x: 5.4, z: 38 }, { x: 9, z: 42 }, { x: 14, z: 43.8 }, { x: 19.4, z: 41.6 }, { x: 21, z: 36.6 }, { x: 18, z: 33.2 }, { x: 13.6, z: 31.4 },
  { x: 13.2, z: 26.4 }, { x: 8.6, z: 22.8 }, { x: 2.4, z: 21.6 }, on(2.6, 8.4), on(8.4, 7.4), on(11.5, 5.2), on(11.7, -3), on(9.8, -8.8), on(5, -9.8), on(0, -9.8), on(-6, -9.8), on(-11, -9.2), on(-14.2, -5), on(-15.5, 1),
];
/** The row by the water ends here, in the list above. */
const LAST = 23;
const FINE = 12;
const bend = (a: number, b: number, c: number, d: number, f: number): number => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3);
const [LINE, FAR, SHORE_AT] = ((): [Pt[], number[], number] => {
  const p: Pt[] = [];
  for (let i = 0; i < WAY.length - 1; i++)
    for (let k = 0; k < FINE; k++) {
      const [a, b, c, d] = [WAY[Math.max(0, i - 1)], WAY[i], WAY[i + 1], WAY[Math.min(WAY.length - 1, i + 2)]];
      p.push({ x: bend(a.x, b.x, c.x, d.x, k / FINE), z: bend(a.z, b.z, c.z, d.z, k / FINE) });
    }
  p.push(WAY[WAY.length - 1]);
  let s = 0;
  const far = p.map((q, i) => (s += i ? Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0));
  return [p, far, far[LAST * FINE]];
})();
/** The leader starts here on the way, with the line behind it. */
const START = (WALKERS - 1) * GAP + 0.3;
/** Seconds from the ground to the sea. */
export const WALK_SECS = (SHORE_AT - START) / PACE;
const LEAVE = (FAR[FAR.length - 1] - SHORE_AT + (WALKERS - 1) * GAP) / AWAY;

/** A place on the way, so many metres along it. */
export function wayAt(s: number): Pt & { yaw: number } {
  let [lo, hi] = [0, FAR.length - 1];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (FAR[m] <= s) lo = m;
    else hi = m;
  }
  const f = clamp((s - FAR[lo]) / Math.max(1e-6, FAR[hi] - FAR[lo]), 0, 1);
  const [a, b] = [LINE[lo], LINE[hi]];
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, yaw: Math.atan2(b.x - a.x, b.z - a.z) };
}

export interface March {
  /** Seconds since the line set off, below zero while it gathers, and metres of the leader along the way. */
  t: number;
  s: number;
  phase: 'ready' | 'walk' | 'shore' | 'away';
  /** World time at which it set off. */
  from: number;
}
/** The lantern walk at a moment of world time, or nothing. It stays at home if it rains at any time of it. */
export function marchOf(time: number, wish?: SkyWish): March | undefined {
  const { day, h } = dayAt(time);
  for (const at of HOURS) {
    const t = ((h - at) * DAY_SECONDS) / 24;
    if (t < -READY || t > WALK_SECS + SHORE + LEAVE) continue;
    const end = at + ((WALK_SECS + SHORE) * 24) / DAY_SECONDS;
    if (fairOf(time, wish)?.kind !== 'lantern' || wetHours(day, wish).some((w) => w.from < end + 0.2 && w.to > at - 0.5)) return undefined;
    const from = time - t;
    if (t < 0) return { t, s: START, phase: 'ready', from };
    if (t < WALK_SECS) return { t, s: START + PACE * t, phase: 'walk', from };
    if (t < WALK_SECS + SHORE) return { t, s: SHORE_AT, phase: 'shore', from };
    return { t, s: SHORE_AT + AWAY * (t - WALK_SECS - SHORE), phase: 'away', from };
  }
  return undefined;
}
export interface Walker extends Pt {
  yaw: number;
  speed: number;
  /** How much of it is there, 0..1: they come and go one after the other. */
  here: number;
  /** Holds a lantern. By the water they give them away one after the other. */
  lamp: boolean;
}
/** The moment in the walk at which child `i` sets its light on the water, s. */
export const letsGo = (i: number): number => WALK_SECS + 7 + i * 1.3;
/** Child number `i` of the line; the first one leads with a drum. */
export function walkerAt(m: March, i: number): Walker {
  const p = wayAt(m.s - i * GAP);
  const { phase, t } = m;
  const here = phase === 'ready' ? smoothstep(-READY + i * 1.1, -READY + 1 + i * 1.1, t) : phase === 'away' ? smoothstep(0, 1.6, FAR[FAR.length - 1] - m.s + i * GAP) : 1;
  const sea = Math.atan2(-0.6, -0.8);
  return { ...p, yaw: phase === 'shore' ? sea : p.yaw, speed: phase === 'walk' ? PACE : phase === 'away' ? AWAY : 0, here, lamp: i > 0 && t < letsGo(i) };
}

/** The small drum in front, two bars of eight steps: `t` in the middle of the skin, `d` softer, `c` on the rim. A step is so long, s. */
const BARS = 't-ddc---t-ddc-c-';
export const TAP = 0.25;
export const tapAt = (step: number): string => BARS[((step % BARS.length) + BARS.length) % BARS.length];
const HANDS = [...BARS].map((c, i) => (c === '-' ? -1 : [...BARS.slice(0, i)].filter((x) => x !== '-').length % 2));
/** How far the stick in the left (0) or right hand is off the skin, 0..1. */
export function tapping(t: number, hand: number): number {
  let near = 9;
  for (let n = Math.floor(t / TAP) - 2; n < t / TAP + 3; n++) if (HANDS[((n % BARS.length) + BARS.length) % BARS.length] === hand) near = Math.min(near, Math.abs(t - n * TAP));
  return smoothstep(0, 0.19, near);
}

/** A lantern in somebody's hand. */
export interface Lamp {
  /** The flame, 0 when it is out. */
  fire: number;
  /** Seconds next to another flame, still at the water, and far away from the line. */
  near: number;
  still: number;
  lost: number;
}
/** Air that passes the candle faster than this shakes it, m/s: so much of the flame goes in a second for every m/s more, and comes back in calm air.
 * A walk is safe unless it goes on straight against the wind; a run is safe only with the wind behind. */
const HOLDS = 5.8;
const SHAKES = 0.3;
const GROWS = 0.4;
/** The flame a moment later, with so much air going past it. */
export const flicker = (fire: number, u: number, dt: number): number => Math.min(1, fire + (u > HOLDS ? -(u - HOLDS) * SHAKES : GROWS) * dt);
/** A body this near on the windward side leaves so much of the wind. */
const BESIDE = 1.25;
const LEE = 0.35;
/** A flame crosses over at this distance, m, after this time, s. */
const REACH = 1.35;
const CATCHES = 0.7;
/** One gets a lantern this near to the line, and gives it back when it has left it for so long, m and s. */
const JOINS = 1.6;
const LEFT = 26;
const LOSES = 6;

/** Air that moves past a candle, m/s. `others`: everybody who may stand in its way. */
export function airPast(at: Vec, go: Vec, time: number, sky: Climate, roof: boolean, others: Iterable<Pt>): number {
  const air = roof ? { x: 0, z: 0 } : wind(at.x, at.y, at.z, time, sky);
  const [x, z] = [air.x - go.x, air.z - go.z];
  const u = Math.hypot(x, z);
  if (u < 0.1) return Math.abs(go.y);
  for (const o of others) {
    const [dx, dz] = [o.x - at.x, o.z - at.z];
    const d = Math.hypot(dx, dz);
    // Somebody is where the air comes from.
    if (d > 0.05 && d < BESIDE && -(dx * x + dz * z) / (d * u) > 0.55) return Math.hypot(u * LEE, go.y);
  }
  return Math.hypot(u, go.y);
}

/** A light on the water. */
export interface Float extends Pt {
  at: number;
  /** Who set it down, 0 for a child. */
  by: number;
}
/** A paper flower goes with a share of the wind. It has reached the open sea this far from the edge, m. */
const SAILS = 0.17;
const OPEN = 32;
export const FLOAT_XU = 15;
/** It lands on the water here, straight ahead of the edge. */
export const SETS = 13.6;
/** Where a light goes in a moment. */
export function drift(f: Pt, time: number, sky: Climate, dt: number): void {
  const w = wind(f.x, 0.5, f.z, time, sky);
  f.x += w.x * SAILS * dt;
  f.z += w.z * SAILS * dt;
}

const busy = (w: World, p: Player): boolean => placeOf(w, p.id) >= 0 || !!lionOf(w.lions, p.id) || !!(p.carry || p.haul || p.lift || p.rope || p.seat || p.by || p.swim || p.roll || p.glide || p.dive?.under);

/** Nobody gives a light away before the line has turned to the sea, s. */
const SEES = WALK_SECS + 4;

/** Hands out lanterns, lets the wind at them and sets them on the water. Runs ten times a second. */
export function stepMarch(g: Game, dt: number): void {
  const w = g.world;
  sail(g, dt);
  const m = marchOf(w.time, w.wish);
  if (!m || m.phase === 'away') {
    w.lamps.clear();
    return;
  }
  let tale = tales.get(w);
  if (tale?.from !== m.from && Math.abs((tale?.from ?? 0) - m.from) > 1) {
    tales.set(w, (tale = { from: m.from, sent: 0, gave: new Set() }));
    if (m.t < 5) g.note(0, 'info', 'Trẻ con đang xếp hàng rước đèn ở sân hội. Đi cùng là có đèn!');
  }
  const kids = Array.from({ length: WALKERS }, (_, i) => walkerAt(m, i)).filter((k) => k.here > 0.5);
  children(w, m, tale!);
  for (const p of w.players.values()) {
    const at = p.body.translation();
    const line = Math.min(...kids.map((k) => Math.hypot(k.x - at.x, k.z - at.z)));
    let l = w.lamps.get(p.id);
    if (busy(w, p)) {
      if (l) w.lamps.delete(p.id);
      continue;
    }
    if (!l) {
      // One lantern for each walk; whoever has set it on the water watches it go.
      if (line > JOINS || Math.abs(at.y - PLAYER_STAND - w.terrain.at(at.x, at.z)) > 0.6 || tale!.gave.has(p.id)) continue;
      w.lamps.set(p.id, (l = { fire: 1, near: 0, still: 0, lost: 0 }));
      w.emit({ t: 'lamp', at: { ...at }, who: p.id, k: 1 });
    }
    l.lost = line > LEFT ? l.lost + dt : 0;
    if (l.lost > LOSES) {
      w.lamps.delete(p.id);
      g.note(p.id, 'info', 'Đi xa hàng rước đèn quá nên bạn trả đèn lại rồi.');
      continue;
    }
    burn(g, p, l, at, kids, dt);
    if (m.t > SEES && l.fire > 0) launch(g, p, l, at, dt, tale!.gave);
    else l.still = 0;
  }
}

function burn(g: Game, p: Player, l: Lamp, at: Vec, kids: readonly Walker[], dt: number): void {
  const w = g.world;
  const friends = [...w.players.values()].filter((o) => o !== p).map((o) => ({ o, at: o.body.translation() }));
  if (l.fire > 0) {
    const u = airPast(at, p.body.linvel(), w.time, w.sky, p.roof, [...kids, ...friends.map((f) => f.at)]);
    const wet = !p.roof && w.sky.rain > 0.2 ? 0.5 : 0;
    l.fire = flicker(l.fire, u, dt) - wet * dt;
    if (l.fire > 0) return;
    Object.assign(l, { fire: 0, near: 0 });
    w.emit({ t: 'lamp', at: { ...at }, who: p.id, k: 0 });
    return;
  }
  const mate = friends.find((f) => (w.lamps.get(f.o.id)?.fire ?? 0) > 0.3 && dist(f.at, at) < REACH);
  const lit = mate || kids.some((k) => k.lamp && Math.hypot(k.x - at.x, k.z - at.z) < REACH);
  l.near = lit ? l.near + dt : 0;
  if (l.near < CATCHES) return;
  Object.assign(l, { fire: 0.7, near: 0 });
  w.emit({ t: 'lamp', at: { ...at }, who: p.id, k: 1 });
  g.discover('ember');
  if (mate) g.discover('ember2');
}

/** Whoever stands still at the edge gives the light to the sea. */
function launch(g: Game, p: Player, l: Lamp, at: Vec, dt: number, gave: Set<number>): void {
  const { b } = fairOn(at.x, at.z);
  const v = p.body.linvel();
  l.still = b < -7 && b > -SETS - 1 && Math.hypot(v.x, v.z) < 1 ? l.still + dt : 0;
  if (l.still < 1.2) return;
  gave.add(p.id);
  g.world.lamps.delete(p.id);
  set(g.world, at, p.id);
  g.discover('march');
}
function set(w: World, at: Pt, by: number): void {
  const { a } = fairOn(at.x, at.z);
  const p = fairAt(a, -SETS);
  w.floats.push({ ...p, at: w.time, by });
  w.emit({ t: 'float', at: v3(at.x, w.terrain.at(at.x, at.z) + 0.6, at.z), to: v3(p.x, 0, p.z), who: by });
}
/** Which walk has been announced, how many of its children have set their light down, and which players have. */
const tales = new WeakMap<World, { from: number; sent: number; gave: Set<number> }>();
function children(w: World, m: March, tale: { sent: number }): void {
  const due = Array.from({ length: WALKERS - 1 }, (_, i) => i + 1).filter((i) => m.t >= letsGo(i)).length;
  while (tale.sent < due) {
    const i = ++tale.sent;
    // Whoever comes late to the walk does not get all of them at once.
    if (m.t - letsGo(i) < 1) set(w, walkerAt(m, i), 0);
  }
}
/** The land breeze takes the lights out; the town is paid for those of its players that get there. */
function sail(g: Game, dt: number): void {
  const w = g.world;
  if (!w.floats.length) return;
  w.floats = w.floats.filter((f) => {
    drift(f, w.time, w.sky, dt);
    if (w.time < f.at || w.time - f.at > 240 || w.terrain.at(f.x, f.z) > -0.1) return false;
    if (fairOn(f.x, f.z).b > -OPEN) return true;
    const p = f.by ? w.players.get(f.by) : undefined;
    if (p) {
      g.xu += FLOAT_XU;
      g.changed = true;
      g.note(0, 'good', `Đèn hoa của ${p.name} đã ra tới khơi! Cả phố được ${FLOAT_XU} Xu.`);
    }
    return false;
  });
}
