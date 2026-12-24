import type RAPIER from '@dimforge/rapier3d-compat';
import type { Part } from './construct';
import { add, addScaled, clamp, dot, len, rotate, scale, sub, v3, type Quat, type Vec } from './math';
import { bellSize, kgOf } from './parts';
import { wind } from './terrain';
import type { Climate } from './weather';

const G = 9.81;
/** A bell of the lowest note swings like a stone on a string of this length, m, and so does its clapper. Smaller ones are smaller every way. */
const CUP = 0.3;
const TONGUE = 0.2;
/** From the axle to the middle of its weight, to the rim, and to the rope that turns it, m. */
const HEAVY = 0.17;
const RIM = 0.34;
const ARM = 0.25;
/** The axle lies this far above the middle of the cell, m. */
export const AXLE = 0.19;
/** How far the clapper goes before it meets the wall, and how far the bell turns before the cot stops it, radians. */
export const GAP = 0.42;
const STOP = 1.35;
/** Weight of the clapper as a share of the bell, how much of its speed it keeps when it bounces off, and what friction takes from the bell and air from the clapper in a second. */
const LIGHT = 0.03;
const SPRINGY = 0.3;
const RUB = 0.5;
const DRAG = 1.1;
/** A hand swings the clapper this fast, and one that meets the wall as fast as this is as loud as it gets, rad/s. Slower than the last one it makes no sound. */
const SWUNG = 9;
const LOUD = 8;
const FAINT = 0.7;
/** The leaf on the clapper: how fast wind of 1 m/s sets it going, rad/s². */
const LEAF = 0.2;
/** Less wind than this does not wake a bell at rest. */
const BREEZE = 0.4;
/** It sends a signal this long after a stroke, s, and strokes closer together than this are one. */
const RINGS = 0.5;
const APART = 0.12;
/** A bell that somebody rang swings on for a while: what it still sounds then is not the work of a breeze, s. */
const CREDIT = 6;
/** Push of a thing that hits it from which it rings, and the one that makes it as loud as it gets, N s. */
const TAP = 8;
const KNOCK = 80;

/** What made it ring: somebody at the clapper, a wire, a rope, wind, something that hit it, its cot moving, or another bell of the same note. */
export type Cause = 'hand' | 'wire' | 'rope' | 'wind' | 'hit' | 'bump' | 'hum';
export interface Toll {
  t: 'toll';
  c: number;
  p: number;
  note: number;
  /** Loudness, 0..1. */
  k: number;
  at: Vec;
  how: Cause;
  /** Whose hands, or whose throw, and from how far away, m. */
  by?: number;
  far?: number;
}

interface Swing {
  /** Angles of the bell and of its clapper in the cot, radians, and how fast they turn. */
  a: number;
  va: number;
  c: number;
  vc: number;
  how: Cause;
  by?: number;
  far?: number;
  /** Turning force of the ropes on it, N m, and how fast its cot went a step ago. */
  pull: number;
  v: Vec;
  /** When it last rang, and since when it has been at rest. */
  rang: number;
  still: number;
  /** A hand takes the clapper back after one stroke. */
  hand: boolean;
  wired: boolean;
  /** The clapper touches the wall. */
  leans: boolean;
  awake: boolean;
  /** Something other than wind set it going, and has for so long still the credit for its strokes, s. */
  credit: number;
}
/** What a bell needs of the machine it hangs in. */
interface Hull {
  con: { id: number };
  bodyOf(p: Part): RAPIER.RigidBody;
  posOf(p: Part): Vec;
  rotOf(p: Part): Quat;
  helm(p: Part): { v: number };
}

/** The bells of one machine. Each is a pendulum with a smaller one inside; it rings whenever the two meet. */
export class Bells {
  readonly parts: Part[] = [];
  private readonly set = new Map<number, Swing>();
  /** Strokes since the last step. */
  private out: Toll[] = [];

  /** Takes over the swing of the bells of the same machine before it was changed. */
  like(o: Bells): void {
    for (const { id } of this.parts) if (o.set.has(id)) this.set.set(id, o.set.get(id)!);
  }
  private of(p: Part): Swing {
    let s = this.set.get(p.id);
    if (!s) this.set.set(p.id, (s = { a: 0, va: 0, c: 0, vc: 0, how: 'bump', pull: 0, v: v3(), rang: -9, still: 0, hand: false, wired: false, leans: false, awake: false, credit: 0 }));
    return s;
  }
  /** Swings the clapper against the wall, once. `way`: to which side. */
  toll(p: Part, how: Cause, k = 1, way = 1, by?: number): void {
    const s = this.of(p);
    Object.assign(s, { how, by, far: undefined, hand: true, leans: false, awake: true, credit: CREDIT });
    s.vc = s.va + way * SWUNG * clamp(k, 0.2, 1);
    s.va += way * 0.5 * k;
  }
  /** A rope pulls on it, N. */
  tug(q: Quat, p: Part, f: Vec, by?: number, far?: number): void {
    const s = this.of(p);
    const below = Math.max(0, -dot(f, rotate(q, UP)));
    const aside = dot(f, rotate(q, SIDE));
    // An arm on the axle, on whichever side the rope comes from, lets a pull from below turn it as well.
    const way = Math.sign(Math.abs(aside) > 0.15 * below ? aside : s.a) || 1;
    const turn = way * (below * ARM + Math.abs(aside) * RIM) * bellSize(p.cfg);
    if (Math.abs(turn) > 0.02 * kgOf(p)) Object.assign(s, { pull: s.pull + turn, how: 'rope', by, far, awake: true, credit: CREDIT });
  }
  /** Something hits it, N s, on the way to `way`. */
  knock(h: Hull, p: Part, j: number, way: number, time: number, by?: number, far?: number): void {
    const s = this.of(p);
    if (j < TAP || time - s.rang < APART * 2) return;
    const size = bellSize(p.cfg);
    Object.assign(s, { how: 'hit', by, far, awake: true, credit: CREDIT });
    s.va = clamp(s.va + (way * j * RIM * size) / turns(p), -5, 5);
    this.ring(h, p, s, clamp(j / KNOCK, 0.2, 1), time);
  }
  /** A bell of the same note sounds nearby. */
  hum(h: Hull, p: Part, k: number, time: number): boolean {
    const s = this.of(p);
    if (time - s.rang < RINGS) return false;
    Object.assign(s, { how: 'hum', by: undefined, far: undefined, awake: true, credit: CREDIT });
    this.ring(h, p, s, k, time);
    return true;
  }
  private ring(h: Hull, p: Part, s: Swing, k: number, time: number): void {
    s.rang = time;
    this.out.push({ t: 'toll', c: h.con.id, p: p.id, note: p.cfg, k: Math.round(k * 100) / 100, at: add(h.posOf(p), rotate(h.rotOf(p), v3(0, AXLE, 0))), how: s.how, by: s.by, far: s.far });
  }

  /** `effort` holds the angle of a bell under the number of its part with a minus sign, `signal` whether it rings. */
  step(h: Hull, signal: Map<number, number>, effort: Map<number, number>, time: number, sky: Climate, dt: number): readonly Toll[] {
    for (const p of this.parts) {
      const s = this.of(p);
      const { v } = h.helm(p);
      if (v > 0 && !s.wired) this.toll(p, 'wire', v);
      s.wired = v > 0;
      const b = h.bodyOf(p);
      // One at rest looks at the wind now and then.
      if (!s.awake && (!b.isDynamic() || b.isSleeping()) && Math.floor((time + p.id * 0.37) * 2) === Math.floor((time + p.id * 0.37 - dt) * 2)) continue;
      const size = bellSize(p.cfg);
      const q = h.rotOf(p);
      const at = add(h.posOf(p), rotate(q, v3(0, AXLE, 0)));
      const go = b.isDynamic() ? b.velocityAtPoint(at) : v3();
      // In a cot that is jerked about, a bell is thrown the other way.
      const jerk = scale(sub(go, s.v), 1 / dt);
      const g = addScaled(v3(0, -G, 0), jerk, -Math.min(1, 80 / Math.max(1e-6, len(jerk))));
      s.v = go;
      const air = wind(at.x, at.y, at.z, time, sky);
      const u = Math.hypot(air.x - go.x, go.y, air.z - go.z);
      // A breeze plays with the clapper on the screen only: here it would never come to rest.
      const blown = blows(u, size) * TONGUE * size > BREEZE ? u : 0;
      if (!s.awake) {
        if (!blown && len(jerk) < 3) continue;
        s.awake = true;
        s.how = len(jerk) < 3 ? 'wind' : 'bump';
        s.by = s.far = undefined;
      }
      const drop = dropIn(q, g);
      s.va += (falls(drop, s.a, CUP * size) + s.pull / turns(p) - RUB * s.va) * dt;
      s.a += s.va * dt;
      if (Math.abs(s.a) > STOP) {
        s.a = Math.sign(s.a) * STOP;
        // Whatever holds it there keeps it still.
        if (s.va * s.a > 0) s.va *= Math.abs(s.va) > 1.5 ? -0.15 : 0;
      }
      dangle(s, drop, blown, size, time, p.id, dt);
      s.pull = 0;
      s.credit -= dt;
      const off = s.c - s.a;
      if (Math.abs(off) > GAP) {
        const way = Math.sign(off);
        const hard = (s.vc - s.va) * way;
        if (hard > 0) {
          // One that leans on the wall already does not strike it.
          if (hard > FAINT && !s.leans && time - s.rang > APART) {
            if (s.credit <= 0 && blown && Math.abs(s.a) < GAP / 2) Object.assign(s, { how: 'wind', by: undefined, far: undefined });
            this.ring(h, p, s, Math.min(1, hard / LOUD), time);
          }
          s.vc = s.va - way * hard * (s.hand || hard < 1.5 ? 0 : SPRINGY);
          s.va += way * hard * LIGHT;
          if (s.hand) Object.assign(s, { hand: false, how: 'bump', by: undefined });
        }
        s.c = s.a + way * GAP;
        s.leans = true;
      } else if (Math.abs(off) < GAP * 0.93) s.leans = false;
      const rings = time - s.rang < RINGS;
      s.still = !rings && Math.abs(s.va) + Math.abs(s.vc) < 0.05 && len(jerk) < 3 ? s.still + dt : 0;
      signal.set(p.id, rings ? 1 : 0);
      effort.set(-p.id, s.a);
      if (s.still < 0.5) continue;
      s.awake = false;
      signal.delete(p.id);
      effort.delete(-p.id);
    }
    const { out } = this;
    if (out.length) this.out = [];
    return out;
  }
}
/** How far a stroke carries over the sea, m: a large bell reaches all islands, a small one its own yard. */
export const carries = (note: number, k: number): number => (60 + 200 * bellSize(note) ** 1.5) * (0.4 + 0.6 * k);
/** Somebody rang it, on purpose and loud enough to mean something: man and beast look up. */
export const calls = (e: Toll): boolean => e.k >= 0.3 && (e.how === 'hand' || e.how === 'rope' || e.how === 'hit');
const UP = v3(0, 1, 0);
/** The way a bell swings when its angle grows: straight across the axle, which lies along X. */
export const SIDE = v3(0, 0, -1);
/** Where things fall to as seen from a cot: straight below it, and to the side a bell swings to, m/s². */
export interface Drop {
  below: number;
  aside: number;
}
export const dropIn = (q: Quat, g: Vec): Drop => ({ below: dot(g, rotate(q, v3(0, -1, 0))), aside: dot(g, rotate(q, SIDE)) });
/** What draws a pendulum of length `l` at the angle `x` back down, rad/s². */
const falls = (d: Drop, x: number, l: number): number => (d.aside * Math.cos(x) - d.below * Math.sin(x)) / l;
/** How wind of `u` m/s shoves the leaf of a clapper, rad/s²: the smaller it is, the more. */
const blows = (u: number, size: number): number => (LEAF * u * u) / size ** 1.5;
/** A clapper swings on for a moment, with nothing in its way. */
export function dangle(s: { c: number; vc: number }, d: Drop, u: number, size: number, time: number, id: number, dt: number): void {
  s.vc += (falls(d, s.c, TONGUE * size) + blows(u, size) * flutter(time, size, id) * Math.cos(s.c) - DRAG * s.vc) * dt;
  s.c += s.vc * dt;
}
/** How hard it is to turn a bell about its axle, kg m². */
const turns = (p: Part): number => kgOf(p) * CUP * HEAVY * bellSize(p.cfg) ** 2;
/** The leaf shakes in the wind near the pace at which the clapper likes to swing, never twice the same way. */
function flutter(t: number, size: number, id: number): number {
  const w = Math.sqrt(G / (TONGUE * size));
  return 0.5 + 0.55 * Math.sin(t * w * 0.93 + id) + 0.4 * Math.sin(t * w * 1.27 + id * 2.3) + 0.35 * Math.sin(t * w * 0.61 + id * 0.7);
}
