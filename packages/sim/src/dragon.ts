import { DRAGON } from './air';
import { calls, carries } from './bell';
import type { Game } from './game';
import { add, clamp, norm, scale, smoothstep, sub, v3, type Vec } from './math';
import { MATS, type MatId } from './materials';
import type { Player } from './players';
import { DAY_SECONDS, FAIR, fairAt, hourAt, SKY, START_HOUR } from './terrain';
import type { World } from './world';

/*
 * The carp that became a dragon. Whoever brings the carp of the island in the clouds five different dishes in one day
 * sees the golden one leap down the fall that night, and come back up as a dragon. It flies its rounds over all islands
 * until dawn, and rests twice in each: along the rim of the island in the clouds, and beside the festival ground.
 * Where it is follows from the clock and the moment it rose.
 */

/** Middle of a pond from the middle of the island, m. */
export const POND_OUT = 9.7;
/** What carp eat, and how many different ones a day it takes. */
export const DISHES: readonly MatId[] = ['rice', 'beans', 'egg', 'candy', 'riceball', 'stew', 'noodles', 'friedrice'];
export const ENOUGH = 5;
/** The hours of the night in which it may rise, and when it has to be gone. */
export const DUSK = 18.5;
const LATE = 3.5;
const DAWN = 5.5;

/** From nose to tail, and where on its back one can hold on, metres behind the nose. */
export const LONG = 15;
export const FRONT = 1.2;
export const REAR = 11.6;
/** The middle of a bean over the spine it sits on. */
export const SEAT = 0.86;
/** It rests this long at each stop, s, and slows down and speeds up by this much, m/s². */
export const STAY = 16;
const EASE = 1.7;
/** Half a wave of its body, m. */
const HALF_WAVE = 7;

const rim = (deg: number, r = 20.4, y = SKY.h + 0.15): Vec => v3(SKY.x + Math.sin((deg * Math.PI) / 180) * r, y, SKY.z + Math.cos((deg * Math.PI) / 180) * r);
const court = (a: number, y = FAIR.h + 0.7): Vec => {
  const p = fairAt(a, -10.6);
  return v3(p.x, y, p.z);
};
/** Up out of the sea at the foot of the eastern fall, and once round the island. It ends where the round begins. */
const RISE: readonly Vec[] = [rim(84, 22.5, -9), rim(92, 22.6, -2), rim(104, 23.4, 8), rim(128, 25, 18), rim(162, 26, 27), rim(198, 26, 35), rim(234, 25, 41), rim(270, 23, 45), rim(300, 21.4, 46.6), rim(322), rim(340), rim(358)];
/** A round: over the crater, the fishing village and low over the sea to the festival ground, then over the workshop and past the frozen island up again. */
const ROUND: readonly Vec[] = [
  rim(22), rim(44, 21.5), v3(16, 47.5, -121), v3(48, 50, -110), v3(88, 53, -101), v3(126, 53, -96), v3(154, 50, -84), v3(168, 43, -58), v3(168, 34, -26), v3(160, 25, 8), v3(150, 17, 40), v3(140, 12.5, 66), v3(122, 10, 86), v3(100, 6, 90), v3(84, 2.6, 74), v3(77, 1.7, 48), v3(73, 1.7, 22), v3(62, 4.5, 2), v3(42, 9.5, -7), v3(22, 10.6, -8.6), court(17, 8.2), court(8.5, 4.3), court(0), court(-9), court(-17, 6),
  v3(-36, 10.5, 15), v3(-56, 14.5, 13), v3(-80, 17, 8), v3(-104, 18, -8), v3(-116, 20, -34), v3(-112, 23, -64), v3(-100, 28, -92), v3(-84, 34, -114), v3(-66, 40, -126), rim(-62, 26, 45), rim(-38), rim(-20), rim(-2),
];
/** The stop beside the festival ground, in the list above. */
const COURT = 23;

const FINE = 24;
/** A line in the air: points, the metres to each from the first, and the seconds. */
interface Line {
  p: Vec[];
  s: number[];
  t: number[];
  long: number;
  secs: number;
}
const far = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const bend = (a: number, b: number, c: number, d: number, f: number): number => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3);
/** The smooth curve through all points of a list but the first and the last two, up to the next one. */
function curve(list: readonly Vec[]): Vec[] {
  const out: Vec[] = [];
  for (let i = 1; i < list.length - 2; i++)
    for (let k = 0; k < FINE; k++) {
      const [a, b, c, d] = [list[i - 1], list[i], list[i + 1], list[i + 2]];
      const f = k / FINE;
      out.push(v3(bend(a.x, b.x, c.x, d.x, f), bend(a.y, b.y, c.y, d.y, f), bend(a.z, b.z, c.z, d.z, f)));
    }
  return [...out, { ...list[list.length - 2] }];
}
const metres = (p: readonly Vec[]): number[] => {
  let s = 0;
  return p.map((q, i) => (s += i ? far(q, p[i - 1]) : 0));
};
/** Faster in the thick air near the sea, m/s. */
const pace = (y: number): number => clamp(8.6 + (SKY.h - y) * 0.09, 8, 12.5);
/**
 * A line with waves of the snake's own on it, small where people climb on. `from`: metres from its start to the first stop of
 * the round, `round`: length of the round, so that the waves of both lines meet there; `stops`: metres from the first stop.
 */
function fly(p: Vec[], from: number, round: number, stops: readonly number[]): Line {
  const flat = metres(p);
  const n = Math.round(round / (2 * HALF_WAVE));
  const waved = p.map((q, i) => {
    const s = flat[i] - from;
    const [o, x] = [p[Math.max(0, i - 1)], p[Math.min(p.length - 1, i + 1)]];
    const l = Math.hypot(x.x - o.x, x.z - o.z) || 1;
    const k = 0.14 + 0.86 * smoothstep(LONG, LONG + 22, Math.min(...stops.map((a) => Math.abs(s - a))));
    const u = (s / round) * Math.PI * 2 * n;
    const side = 0.8 * k * Math.sin(u);
    return v3(q.x - ((x.z - o.z) / l) * side, q.y + 0.42 * k * Math.sin(u + 1.3), q.z + ((x.x - o.x) / l) * side);
  });
  const s = metres(waved);
  let t = 0;
  const times = s.map((m, i) => {
    if (!i) return 0;
    const mid = (flat[i] + flat[i - 1]) / 2 - from;
    return (t += (m - s[i - 1]) / Math.min(pace(waved[i].y), Math.sqrt(2 * EASE * Math.min(...stops.map((a) => Math.abs(mid - a))))));
  });
  return { p: waved, s, t: times, long: s[s.length - 1], secs: t };
}
const [LOOP, UP, HALFWAY] = ((): [Line, Line, number] => {
  const round = curve([ROUND[ROUND.length - 1], ...ROUND, ROUND[0], ROUND[1]]);
  const flat = metres(round);
  const all = flat[flat.length - 1];
  const stops = [0, flat[COURT * FINE], all];
  const up = curve([add(RISE[0], v3(0, -8, 0)), ...RISE, ROUND[0], ROUND[1]]);
  const loop = fly(round, 0, all, stops);
  return [loop, fly(up, metres(up)[up.length - 1], all, [0]), loop.s[COURT * FINE]];
})();

/** Place in a list of rising numbers, and how far on to the next. */
function find(list: readonly number[], v: number): [i: number, f: number] {
  let [lo, hi] = [0, list.length - 1];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (list[m] <= v) lo = m;
    else hi = m;
  }
  return [lo, clamp((v - list[lo]) / Math.max(1e-6, list[hi] - list[lo]), 0, 1)];
}
const at = (l: Line, s: number): Vec => {
  const [i, f] = find(l.s, s);
  return v3(l.p[i].x + (l.p[i + 1].x - l.p[i].x) * f, l.p[i].y + (l.p[i + 1].y - l.p[i].y) * f, l.p[i].z + (l.p[i + 1].z - l.p[i].z) * f);
};
const when = (l: Line, t: number): number => {
  const [i, f] = find(l.t, t);
  return l.s[i] + (l.s[i + 1] - l.s[i]) * f;
};

/** Seconds from the sea to the first stop, for a round with its two rests, and to vanish in the clouds after the last. */
export const RISING = UP.secs;
export const LAP = LOOP.secs + 2 * STAY;
const LEAVES = STAY + 20;
export const LAP_LONG = LOOP.long;
/** Metres from the rim of the island in the clouds to the stop beside the festival ground. */
export const COURT_AT = HALFWAY;
const COURT_T = LOOP.t[COURT * FINE];

/** World seconds from an hour of the day to the next time it is another. */
const until = (from: number, to: number): number => ((((to - from) % 24) + 24) % 24) * (DAY_SECONDS / 24);
/** The golden carp takes this long to jump down the fall, s. */
export const LEAP = 6;
/** Where the golden carp is in those seconds: three hops down the rill, then over the edge. */
const HOPS: readonly (readonly [until: number, to: number, high: number])[] = [[0.8, 13.6, 0.9], [1.5, 17, 1], [2.2, 20, 0.8]];
export function carpAt(t0: number, time: number): { p: Vec; way: Vec } | undefined {
  const t = time - t0 + LEAP;
  if (t < 0 || t >= LEAP) return undefined;
  const place = (u: number): Vec => {
    let [from, x] = [0, POND_OUT];
    for (const [end, to, high] of HOPS) {
      const f = (u - from) / (end - from);
      if (f < 1) return v3(SKY.x + x + (to - x) * Math.max(0, f), SKY.h + 0.05 + 4 * high * f * (1 - f), SKY.z);
      [from, x] = [end, to];
    }
    // One last leap over the edge, and down to the sea.
    const f = (u - from) / (LEAP - from);
    const fall = SKY.h + 1;
    return v3(SKY.x + x + 3 * f, SKY.h + 0.05 + 11 * f - (fall + 11) * f * f, SKY.z + 1.5 * f);
  };
  return { p: place(t), way: norm(sub(place(t + 0.04), place(t - 0.04))) };
}
/** When the dragon rises, if the carp have had enough at this moment. */
export function risesAt(time: number): number {
  const h = hourAt(time);
  return h >= DUSK || h < LATE ? time + LEAP + 1 : time + until(h, DUSK);
}
/** Rounds from its rise until dawn. */
const lapsOf = (t0: number): number => Math.max(1, Math.floor((until(hourAt(t0), DAWN) - RISING) / LAP));
/** When it is gone again. */
export const goneAt = (t0: number): number => t0 + RISING + lapsOf(t0) * LAP + LEAVES;

export interface Flight {
  /** Metres its nose has come since the first stop, below zero while it rises, and where it turns up into the clouds. */
  s: number;
  end: number;
  /** m/s. */
  speed: number;
  /** Rounds begun. */
  lap: number;
}
/** Metres of a round after so many seconds of it, rests and all. */
function round(u: number): number {
  if (u < STAY) return 0;
  const t = u - STAY;
  return when(LOOP, t < COURT_T ? t : Math.max(COURT_T, t - STAY));
}
/** Where the dragon that rose at `t0` is. */
export function dragonAt(t0: number, time: number): Flight | undefined {
  const t = time - t0;
  if (!(t >= 0) || time > goneAt(t0)) return undefined;
  const laps = lapsOf(t0);
  const end = laps * LOOP.long;
  const gone = (x: number): number => {
    if (x < RISING) return when(UP, Math.max(0, x)) - UP.long;
    const lap = Math.min(laps, Math.floor((x - RISING) / LAP));
    return lap * LOOP.long + round(x - RISING - lap * LAP);
  };
  return { s: gone(t), end, speed: Math.max(0, gone(t + 0.05) - gone(t - 0.05)) / 0.1, lap: Math.floor(Math.max(0, t - RISING) / LAP) };
}
/** A bell called the dragon: from where, and when it roars back. */
export interface Answer {
  at: Vec;
  time: number;
}
/** Seconds since it last roared: as it breaks out of the sea, each time it sets off again, and in answer to a bell. */
export function sinceRoar(t0: number, time: number, answer?: Answer): number {
  const own = roared(t0, time);
  return answer && time >= answer.time ? Math.min(own, time - answer.time) : own;
}
function roared(t0: number, time: number): number {
  const t = time - t0;
  const u = t - RISING;
  if (u < STAY - 1) return t < 1.4 ? 99 : t - 1.4;
  const lap = Math.floor(u / LAP) * LAP;
  return Math.min(...[STAY - 1, STAY + COURT_T + STAY - 1, STAY - 1 - LAP].map((x) => u - lap - x).filter((x) => x >= 0));
}
/** How far it has left its way for the clouds, m. */
const lift = (s: number, end: number): number => (Math.max(0, s - end - 12) / 11) ** 2;
/** A point of its spine: `s` metres along the way it flies. */
export function spine(s: number, end: number): Vec {
  if (s < -UP.long) return add(UP.p[0], v3(0, s + UP.long, 0));
  const p = s < 0 ? at(UP, s + UP.long) : at(LOOP, s % LOOP.long);
  p.y += lift(s, end);
  return p;
}
/** Which way it points there. */
export const heading = (s: number, end: number): Vec => norm(sub(spine(s + 0.35, end), spine(s - 0.35, end)));

/** The way without the waves of the snake: a point between two half a wave apart. */
const calmly = (s: number, end: number): Vec => scale(add(spine(s - HALF_WAVE / 2, end), spine(s + HALF_WAVE / 2, end)), 0.5);
/** The pearl it chases, this far before its nose, and how near a bean has to come, m. */
const AHEAD = 3;
const CATCH = 1.6;
export const GEM_XU = 80;
export function pearlAt(f: Flight, time: number): Vec {
  const calm = 1 - smoothstep(1, 5, f.speed);
  const p = calmly(f.s + AHEAD, f.end);
  // While it rests the pearl dances high over its head.
  return v3(p.x + 0.35 * Math.sin(time * 1.7), p.y + 0.9 + 5.5 * calm + 0.3 * Math.sin(time * 2.3), p.z + 0.35 * Math.cos(time * 1.3));
}

interface Rider {
  /** Metres behind the nose. */
  back: number;
  at: number;
  /** What is left of the hop into the seat. */
  off: Vec;
  /** It had to let go of something, and has not been told why. */
  drops: boolean;
}
/** The dragon of this night, as long as it is in the air. */
export class Dragon {
  now?: Flight;
  readonly riders = new Map<number, Rider>();
  /** The bell it answers in this round, and whether everybody has been told where it is. */
  answer?: Answer;
  told = true;
  lap = -1;
  private time = -1;
  constructor(readonly t0: number) {}
  /** Where it is at this tick. */
  at(time: number): Flight | undefined {
    if (time !== this.time) this.now = dragonAt(this.t0, time);
    this.time = time;
    return this.now;
  }
}

/** Walking along its back, m/s, and how near two beans sit. */
const CREEP = 2.4;
const ROOM = 0.75;
/** The jump off its back: up, and the way the keys say. */
const HOP = 4.4;
const DASH = 7;
/** Lifted this far over its way it lets go of everybody. */
const HIGH = 34;

/** Lets a bean climb on, walk along the back and jump off. True while the dragon carries it. */
export function mount(w: World, p: Player, dt: number): boolean {
  const { dragon } = w;
  if (!dragon) return false;
  const f = dragon.at(w.time);
  const was = dragon.riders.get(p.id);
  const pos = p.body.translation();
  const inp = p.input;
  if (!f || lift(f.s, f.end) > HIGH) {
    if (was) leave(w, p, f, v3());
    return false;
  }
  if (!was) {
    if (p.jumpLock > 0 || p.roll || p.swim) return false;
    const mid = spine(f.s - LONG / 2, f.end);
    if (far(mid, pos) > LONG) return false;
    let [back, near] = [0, 9];
    for (let k = FRONT; k <= REAR; k += 0.35) {
      const q = spine(f.s - k, f.end);
      const d = far(v3(q.x, q.y + SEAT, q.z), pos);
      if (d < near) [back, near] = [k, d];
    }
    const q = spine(f.s - back, f.end);
    const [dx, dz, dy] = [q.x - pos.x, q.z - pos.z, pos.y - q.y];
    const flat = Math.hypot(dx, dz);
    // From above it catches everybody; from the side one walks up to it while it rests.
    const lands = !p.grounded && flat < 0.95 && dy > 0.1 && dy < 1.7;
    const steps = f.speed < 2 && flat < 2.1 && Math.abs(dy) < 1.7 && inp.mx * dx + inp.mz * dz > 0.35 * flat;
    if (!lands && !steps) return false;
    // Both hands are needed up there, except for what is held close.
    const drops = !!(p.lift || p.haul || p.rope);
    if (drops) w.letGo(p);
    dragon.riders.set(p.id, { back, drops, at: w.time, off: sub(pos, v3(q.x, q.y + SEAT, q.z)) });
    w.emit({ t: 'jump', at: { ...pos }, who: p.id });
  }
  const r = dragon.riders.get(p.id)!;
  if (inp.jump && !p.jumpWas && w.time - r.at > 0.3) {
    p.jumpWas = true;
    leave(w, p, f, v3(inp.mx * DASH, HOP, inp.mz * DASH));
    return false;
  }
  const way = heading(f.s - r.back, f.end);
  const go = inp.mx * way.x + inp.mz * way.z;
  if (Math.abs(go) > 0.3) {
    const next = clamp(r.back - go * CREEP * dt, FRONT, REAR);
    const shut = [...dragon.riders].some(([id, o]) => id !== p.id && Math.abs(o.back - next) < ROOM && Math.abs(o.back - next) < Math.abs(o.back - r.back));
    if (!shut) r.back = next;
  }
  const fade = Math.exp(-7 * dt);
  r.off = scale(r.off, fade);
  const seat = spine(f.s - r.back, f.end);
  const to = add(v3(seat.x, seat.y + SEAT, seat.z), r.off);
  const v = sub(to, pos);
  const hold = Math.min(1, 30 / Math.max(1e-6, Math.hypot(v.x, v.y, v.z) / dt)) / dt;
  p.body.setLinvel(v3(v.x * hold, v.y * hold + 9.81 * dt, v.z * hold), true);
  const yaw = Math.atan2(way.x, way.z);
  p.face += Math.atan2(Math.sin(yaw - p.face), Math.cos(yaw - p.face)) * Math.min(1, dt * 6);
  p.grounded = true;
  p.floor = null;
  p.swim = p.glide = p.roll = false;
  p.flown = undefined;
  p.air = 0;
  p.jumpWas = inp.jump;
  return true;
}
function leave(w: World, p: Player, f: Flight | undefined, jump: Vec): void {
  const r = w.dragon?.riders.get(p.id);
  if (!r) return;
  w.dragon!.riders.delete(p.id);
  const v = f ? scale(norm(sub(calmly(f.s - r.back + 1, f.end), calmly(f.s - r.back - 1, f.end))), f.speed) : v3();
  p.body.setLinvel(add(v, jump), true);
  const pos = p.body.translation();
  p.flown = { x: pos.x, z: pos.z, at: w.time, by: DRAGON };
  p.grounded = false;
  p.jumpLock = 0.6;
  // The lantern opens with the next press.
  p.spent = true;
  w.emit({ t: 'jump', at: { ...pos }, who: p.id });
}

/** What the carp have had since the last dawn. */
export interface Feast {
  day: number;
  ate: MatId[];
}
const dayOf = (time: number): number => Math.floor(time / DAY_SECONDS + (START_HOUR - DAWN) / 24);
/** Dishes of this day. */
export const eaten = (c: Feast | undefined, time: number): readonly MatId[] => (c?.day === dayOf(time) ? c.ate : []);
/** The pond beside somebody who stands on the island in the clouds, 0 or 1. */
export function pondNear(at: Vec, r = 4.6): number | undefined {
  if (Math.abs(at.y - SKY.h) > 3) return undefined;
  const k = [-1, 1].findIndex((side) => Math.hypot(at.x - SKY.x - side * POND_OUT, at.z - SKY.z) < r);
  return k < 0 ? undefined : k;
}
/** Food for the carp, out of a hand or out of a crate that fell into their pond. */
function eat(g: Game, mat: MatId, k: number, who: string): string | void {
  const { time } = g.world;
  if (g.dragon !== undefined) return 'Cá chép vàng đi vắng rồi. Tìm nó trên trời ấy!';
  const ate = [...eaten(g.carp, time)];
  if (ate.includes(mat)) return `Hôm nay cá ăn ${MATS[mat].name.toLowerCase()} rồi, chúng thích món khác.`;
  if (who && !g.take({ [mat]: 1 })) return `Hết ${MATS[mat].name.toLowerCase()} rồi.`;
  g.carp = { day: dayOf(time), ate: [...ate, mat] };
  g.changed = true;
  g.world.emit({ t: 'carp', at: v3(SKY.x + (k ? 1 : -1) * POND_OUT, SKY.h + 0.1, SKY.z), n: ate.length + 1 });
  g.discover('carp');
  if (ate.length + 1 < ENOUGH) return g.note(0, 'info', `${who || 'Cả thùng rơi xuống ao'}: cá chép ăn ${MATS[mat].name.toLowerCase()}. ${ate.length + 1}/${ENOUGH} món hôm nay.`);
  g.dragon = risesAt(time);
  g.gem = false;
  g.note(0, 'level', 'Cá chép vàng no bụng rồi!', g.dragon - time < 30 ? 'Nhìn thác nước bên bờ đông Đảo Mây kìa!' : 'Tối nay, lúc 18 giờ 30, hãy nhìn lên Đảo Mây.');
}
/** A handful for the carp: the command `feed` without an animal. */
export function feedCarp(g: Game, p: Player, mat: MatId): string | void {
  const k = pondNear(p.body.translation());
  if (k === undefined) return 'Phải đứng cạnh ao cá trên Đảo Mây.';
  if (!DISHES.includes(mat)) return `Cá chép không ăn ${MATS[mat].name.toLowerCase()}.`;
  return eat(g, mat, k, p.name);
}

/** It takes a moment to turn its head, s; sound runs this fast, m/s. */
const THINKS = 0.9;
const SOUND = 343;
/** Eight winds, from the east round by the south, as the map lies. */
const WINDS = ['đông', 'đông nam', 'nam', 'tây nam', 'tây', 'tây bắc', 'bắc', 'đông bắc'];
/** Once in every round it answers a bell that somebody rings, however far off, if the bell is large enough to be heard there. */
export function hearken(g: Game): void {
  const w = g.world;
  const { dragon } = w;
  const f = dragon?.at(w.time);
  if (!dragon || !f || f.s < 0 || f.s > f.end || f.lap === dragon.lap || roared(dragon.t0, w.time) < 4) return;
  for (const e of w.events) {
    if (e.t !== 'toll' || !calls(e)) continue;
    const d = far(spine(f.s, f.end), e.at);
    if (d > carries(e.note, e.k)) continue;
    Object.assign(dragon, { lap: f.lap, told: false, answer: { at: e.at, time: w.time + d / SOUND + THINKS } });
    g.changed = true;
    return;
  }
}
/** Its roar tells where it is. */
function tell(g: Game, d: Dragon): void {
  const f = d.now;
  if (d.told || !d.answer || !f || g.world.time < d.answer.time) return;
  d.told = true;
  const p = spine(f.s, f.end);
  const [x, z] = [p.x - d.answer.at.x, p.z - d.answer.at.z];
  const long = Math.round(Math.hypot(x, z) / 10) * 10;
  g.note(0, 'info', `Rồng gầm đáp tiếng chuông ${long < 30 ? 'từ ngay gần đó' : `từ phía ${WINDS[(Math.round(Math.atan2(z, x) / (Math.PI / 4)) + 8) % 8]}, cách chừng ${long} mét`}!`);
}

/** Runs ten times a second. */
export function stepDragon(g: Game): void {
  const w = g.world;
  // A crate of food that comes to lie in a pond is a dish as well.
  if (g.dragon === undefined)
    for (const it of w.items.values()) {
      if (!it.load || it.fixed || !DISHES.includes(it.load.mat)) continue;
      const k = pondNear(w.itemPos(it.id), 2.2);
      if (k === undefined || eaten(g.carp, w.time).includes(it.load.mat) || [...w.players.values()].some((p) => p.carry === it.id)) continue;
      eat(g, it.load.mat, k, '');
      w.removeItem(it.id);
      break;
    }
  const t0 = g.dragon;
  if (t0 === undefined || w.time > goneAt(t0) || w.time < t0 - DAY_SECONDS) {
    if (t0 !== undefined) {
      g.dragon = undefined;
      g.changed = true;
    }
    w.dragon = undefined;
    return;
  }
  if (w.time < t0) return;
  if (w.dragon?.t0 !== t0) {
    w.dragon = new Dragon(t0);
    if (w.time - t0 < 2) g.note(0, 'info', 'Rồng bay lên từ thác phía đông Đảo Mây! Nó hay nghỉ ở bờ nam Đảo Mây và cạnh sân hội.');
  }
  const { riders } = w.dragon!;
  if (w.time - t0 < 1 && !g.found.includes('dragon')) g.discover('dragon');
  for (const [id, r] of riders) {
    const p = w.players.get(id);
    if (!p || p.seat || p.by) riders.delete(id);
    else if (r.drops) {
      r.drops = false;
      g.note(id, 'info', 'Leo lên rồng thì phải buông thứ đang kéo ra.');
    }
  }
  const long = [...riders.values()].filter((r) => w.time - r.at > 4).length;
  if (long) g.discover('wyrm');
  if (long > 1) g.discover('wyrm2');
  tell(g, w.dragon!);
  stepPearl(g);
}

/** Looks for a hand on the pearl. */
function stepPearl(g: Game): void {
  const w = g.world;
  const f = w.dragon?.at(w.time);
  if (!f || g.gem || f.speed < 4 || f.s < 0 || f.s > f.end) return;
  const at = pearlAt(f, w.time);
  for (const p of w.players.values()) {
    if (p.seat || p.by || w.dragon!.riders.has(p.id) || far(p.body.translation(), at) > CATCH) continue;
    g.gem = true;
    g.xu += GEM_XU;
    g.changed = true;
    w.emit({ t: 'gem', at });
    g.discover('gem');
    g.note(0, 'good', `${p.name} chộp được ngọc rồng! Cả phố được ${GEM_XU} Xu.`);
    return;
  }
}
