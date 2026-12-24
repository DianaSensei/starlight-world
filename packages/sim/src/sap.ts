import { fairOf } from './fair';
import type { Game } from './game';
import { clamp, smoothstep, v3, type Vec } from './math';
import { PLAYER_STAND, type Player } from './players';
import { FAIR, fairAt, fairOn } from './terrain';
import type { World } from './world';

/*
 * The bamboo pole dance on the festival ground. People sit in two rows and clap six pairs of poles: twice on the ground,
 * apart, and once together. Whoever dances steps in between a pair while it is open, and out before it shuts.
 * The poles sound all through a spring festival. At any other time the people come running as soon as a bean steps in.
 */

/** Pairs of poles, metres from one to the next, where the first one lies along the ground, and half their length. */
export const PAIRS = 6;
export const PITCH = 1.42;
export const FIRST = -10.4;
export const HALF = 1.7;
/** Where a pair of poles lies, `side` metres along it. */
export const pairAt = (i: number, side = 0): { x: number; z: number } => fairAt(FIRST + i * PITCH, side);

/** Half the way between the two poles of a pair, open and shut. */
export const OPEN = 0.38;
const SHUT = 0.055;
/** One round of three beats, s, first the calm part of the song and then the quick one, and rounds in each. */
const LONG = [1.5, 1.2] as const;
const ROUNDS = [16, 12] as const;
export const SONG = ROUNDS[0] + ROUNDS[1];
const LASTS = ROUNDS[0] * LONG[0] + ROUNDS[1] * LONG[1];
/** The third beat, on which the poles meet, as a share of a round. */
export const CLAP = 2 / 3;

export interface Clap {
  /** Rounds since the music began, below zero before it. */
  n: number;
  /** How far this round has come, 0..1, and how long it is, s. */
  u: number;
  long: number;
  /** Half the way between two poles, m. */
  gap: number;
}
/** What the poles do `s` seconds after the music began. */
export function clapAt(s: number): Clap {
  if (s < 0) return { n: -1, u: 0, long: LONG[0], gap: OPEN };
  const song = Math.floor(s / LASTS);
  const t = s - song * LASTS;
  const slow = ROUNDS[0] * LONG[0];
  const long = LONG[t < slow ? 0 : 1];
  const r = t < slow ? t / long : (t - slow) / long;
  const u = r % 1;
  return { n: song * SONG + (t < slow ? 0 : ROUNDS[0]) + Math.floor(r), u, long, gap: OPEN + (SHUT - OPEN) * (smoothstep(CLAP - 0.1, CLAP, u) - smoothstep(0.91, 1, u)) };
}

/** Feet this much above the ground are over the poles. */
const LOW = 0.17;
/** So close to the middle of a pair, one stands between the poles. */
const WITHIN = 0.3;
/** Feet that leave this long after the poles have met still slip out, s: over a slow line the key arrives late. */
const LATE = 0.18;
/** Whoever lets go of the keys drifts this fast, m/s, to the middle of the pair or of the gap it is in: one tap is one step. */
const DRIFT = 2.4;
const PAST = 0.12;
/** How fast the poles throw it up, m/s, and how long it flies, s: down again before the poles open, so that it can go on with the next beat. */
const KICK = 4.6;
const AIR = 0.35;
/** Rounds without a step after which a dance is over. */
const REST = 3;
/** The people sit down before they begin, and stay a while when nobody dances, s. */
export const COMING = 2.4;
const STAY = 9;
/** Pairs in a row: one way through, and enough for the town to pay a dancer at the festival. */
export const WAY = PAIRS;
const PRAISED = 12;
const PRIZE = 20;

export interface Dancer {
  /** Pairs danced through in a row. */
  n: number;
  /** The pair it stepped into in this round, and the last one that counted. */
  into: number;
  last: number;
  /** The last round looked at, and rounds since a step counted. */
  seen: number;
  idle: number;
  /** The way it last walked along the row, -1, 0 or 1. */
  way: number;
}
export interface Sap {
  /** World time at which the music begins. */
  at: number;
  /** World time at which a bean was last seen near. */
  used: number;
  dancers: Map<number, Dancer>;
  /** Dances that are over: who, and how many pairs. */
  over: [who: number, n: number][];
}

/** Ends a dance; one that was long enough is told to the town. */
function leave(sap: Sap, id: number): void {
  const d = sap.dancers.get(id);
  if (d && d.n >= WAY) sap.over.push([id, d.n]);
  sap.dancers.delete(id);
}

/** A bean on the poles; runs with every step of its body. */
export function hop(w: World, p: Player, dt: number): void {
  const { sap } = w;
  if (!sap) return;
  const at = p.body.translation();
  if (Math.abs(at.x - FAIR.x) > 16 || Math.abs(at.y - FAIR.h) > 4) return leave(sap, p.id);
  const { a, b } = fairOn(at.x, at.z);
  const place = (a - FIRST) / PITCH;
  const pair = Math.round(place);
  const on = Math.abs(b) < HALF && place > -1.2 && place < PAIRS + 0.3 && !p.seat && !p.by && !p.rope;
  const c = clapAt(w.time - sap.at);
  let d = sap.dancers.get(p.id);
  if (!d) {
    if (!on) return;
    sap.dancers.set(p.id, (d = { n: 0, into: -1, last: -1, seen: c.u < CLAP ? c.n - 1 : c.n, idle: 0, way: 0 }));
  }
  const low = at.y - PLAYER_STAND - FAIR.h < LOW;
  const within = on && low && pair >= 0 && pair < PAIRS && Math.abs(place - pair) * PITCH < WITHIN;
  const { mx, mz } = p.input;
  if (Math.hypot(mx, mz) > 0.1) d.way = Math.sign(Math.round(3 * (0.8 * mx - 0.6 * mz)));
  else if (on && low && p.grounded) {
    // On to the next spot the way it was walking; past one by no more than this, it goes back to it.
    const spot = Math.round(place * 2 + d.way * (0.5 - 2 * PAST)) / 2;
    const go = clamp((clamp(spot, -0.5, PAIRS - 0.5) - place) * PITCH, -DRIFT * dt, DRIFT * dt);
    if (Math.abs(go) < 0.01) d.way = 0;
    p.body.setTranslation({ x: at.x + 0.8 * go, y: at.y, z: at.z - 0.6 * go }, true);
  }
  if (within && c.gap > OPEN * 0.8 && c.u < CLAP) d.into = pair;
  if (c.n < 0 || c.n <= d.seen || (c.u - CLAP) * c.long < LATE) return;
  d.seen = c.n;
  const spot = v3(at.x, FAIR.h + 0.1, at.z);
  if (within) {
    // Caught: the poles knock it off its feet and into the gap beside them, where it can start again.
    const side = place < pair ? -1 : 1;
    const out = ((pair + side / 2 - place) * PITCH) / AIR;
    p.body.setLinvel(v3(0.8 * out, KICK, -0.6 * out), true);
    p.jumpLock = 0.2;
    if (d.n >= WAY) sap.over.push([p.id, d.n]);
    Object.assign(d, { n: 0, into: -1, last: -1, idle: 0, way: 0 });
    w.emit({ t: 'sap', at: spot, who: p.id, n: 0 });
  } else if (d.into >= 0 && d.into !== d.last) {
    Object.assign(d, { n: d.n + 1, last: d.into, into: -1, idle: 0 });
    w.emit({ t: 'sap', at: spot, who: p.id, n: d.n });
  } else if (++d.idle >= REST || !on) {
    leave(sap, p.id);
  } else d.into = -1;
}

/** Starts and stops the music, and tells the town how the dances went. */
export function stepSap(g: Game): void {
  const w = g.world;
  const fair = fairOf(w.time, w.wish);
  const party = !!fair?.on && fair.kind === 'sap';
  const near = [...w.players.values()].some((p) => {
    const at = p.body.translation();
    const { a, b } = fairOn(at.x, at.z);
    return Math.abs(b) < HALF && a > FIRST - 1.4 && a < FIRST + PAIRS * PITCH + 0.1 && Math.abs(at.y - FAIR.h - 0.6) < 0.8;
  });
  const { sap } = w;
  // Whoever slept through the night finds the ground empty.
  if (sap && !party && !near && (w.time - sap.used > STAY || w.time < sap.used)) {
    w.sap = undefined;
    g.changed = true;
    return;
  }
  if (!sap) {
    if (!party && !near) return;
    w.sap = { at: w.time + COMING, used: w.time, dancers: new Map(), over: [] };
    g.changed = true;
    return;
  }
  if (near || party) sap.used = w.time;
  const best = Math.max(0, ...[...sap.dancers].filter(([id]) => w.players.has(id)).map(([, d]) => d.n));
  if (best >= WAY) g.discover('sap');
  if ([...sap.dancers.values()].filter((d) => d.n >= WAY).length > 1) g.discover('sap2');
  if (best >= SONG) g.discover('sap3');
  if (party && best >= PRAISED) praise(g);
  for (const [who, n] of sap.over.splice(0)) {
    const p = w.players.get(who);
    if (!p) continue;
    const was = g.stats.sap ?? 0;
    if (n > was) {
      g.stats.sap = n;
      g.changed = true;
      g.note(0, 'good', `Kỷ lục nhảy sạp: ${p.name} qua liền ${n} cặp sào.`);
    } else g.note(who, 'info', `Qua liền ${n} cặp sào, kỷ lục phố ${was}.`);
  }
}

/** The town pays once for a good dance at each festival. */
const paid = new WeakMap<Game, number>();
function praise(g: Game): void {
  const day = Math.floor(g.world.time / 1440);
  if (paid.get(g) === day) return;
  paid.set(g, day);
  g.xu += PRIZE;
  g.changed = true;
  g.note(0, 'good', `Bà con vỗ tay rào rào! Hội thưởng ${PRIZE} Xu cho người nhảy sạp.`);
}

/** Somebody who knows the dance: where they are, and how high their feet, `s` seconds after the music began. */
export function dancerAt(s: number, no: number): { p: Vec; yaw: number; hop: number } {
  const { n, u } = clapAt(Math.max(0, s));
  // One way through and back, a step in and a step out on every round.
  const lap = PAIRS * 2;
  const leg = (k: number): number => {
    const m = (k + 3 + no * 5) % lap;
    return m < PAIRS ? m : lap - 1 - m;
  };
  const back = (n + 3 + no * 5) % lap >= PAIRS;
  const [i, next] = [leg(n), leg(n + 1)];
  // In on the first beat, out before the poles meet.
  const away = back ? -0.5 : 0.5;
  const from = i - away;
  const step = (a: number, b: number): number => clamp((u - a) / (b - a), 0, 1);
  const [into, out] = [step(0, 0.2), step(0.42, 0.6)];
  const place = from + (i - from) * into + away * out;
  const up = 0.34 * (Math.sin(Math.PI * into) + Math.sin(Math.PI * out)) + 0.12 * Math.max(0, Math.sin(Math.PI * step(0.68, 0.86)));
  const at = fairAt(FIRST + place * PITCH, no % 2 ? 1 : -1);
  const face = Math.atan2(0.8, -0.6) + (back ? Math.PI : 0);
  // It turns round on the last beat at either end.
  const yaw = next === i ? face + Math.PI * step(0.66, 0.95) : face;
  return { p: v3(at.x, FAIR.h, at.z), yaw, hop: up };
}
