import type RAPIER from '@dimforge/rapier3d-compat';
import { cargoDef, type KiteKind } from './cargo';
import { add, addScaled, clamp, dot, len, lerp, norm, scale, sub, v3, type Vec } from './math';
import { farEnd, type Rope } from './rope';
import { wind } from './terrain';
import type { World } from './world';

/*
 * A paper kite is goods on a thin line, and that is one of our ropes: long, light and easily torn. The air carries the kite, the line
 * only keeps it from being blown away. Without that pull it finds no hold in the air and tumbles down like a leaf.
 */
export interface KiteDef {
  /** Paper, m², and its lift and drag at the angle to the wind at which its tail holds it. */
  area: number;
  lift: number;
  drag: number;
  /** Air that has to move along with so much paper, kg. */
  air: number;
  /** Pull that tears its line, N, and the one for every m/s at which that runs out through hands that let it. */
  tear: number;
  eases: number;
}
export const KITES: Readonly<Record<KiteKind, KiteDef>> = {
  kite_ca: { area: 2.7, lift: 0.8, drag: 0.42, air: 1.4, tear: 110, eases: 10 },
  kite_den: { area: 2.9, lift: 0.82, drag: 0.4, air: 1.6, tear: 130, eases: 13 },
  kite_sao: { area: 3.1, lift: 1.05, drag: 0.36, air: 1.7, tear: 200, eases: 15 },
};
/** One that is in the world. */
export interface Kite {
  /** The goods that it is, and its line. */
  id: number;
  kind: KiteKind;
  rope: number;
  /** How well it stands in the wind: 0 tumbles like a leaf, 1 is a sail. */
  full: number;
  /** For how long it has been lying still, s, and whether it is in the air. */
  still: number;
  up: boolean;
  /** Who had it in the arms a moment ago, who took it from the rack, and for how long nobody has cared for it, s. */
  by: number;
  of: number;
  idle: number;
  /** Whose hands were on the line last. */
  last?: number;
  /** For how long it has been high up, s, and how high it was at most, m above the hands. */
  high: number;
  top: number;
  /** When somebody let it go while a friend held the line. */
  pair?: { at: number };
  /** Where hands last held the line, and where something stood when it began to pull that. */
  hand?: Vec;
  tow?: Vec;
}

/** Bamboo bends and spills the wind: at this speed only half of the force is left, m/s. */
const BENDS = 11;
/** A kite without pull lies in the air every which way: drag of its paper then. */
const TUMBLE = 0.7;
/** Its tail keeps the nose up; so much it leans the way its line leads. */
const LEANS = 0.45;
/** It fills with wind within a fifth of a second and loses it in half of one, 1/s. */
const FILLS = 5;
const SPILLS = 2;
/** Heavy rain soaks the paper: so much of the lift is gone then. */
const SOAKED = 0.12;
/** From this pull on a line is tight, N. */
const TIGHT = 0.8;
/** Slower than this it lies still, m/s, and after so long it is no longer in the air, s. */
const STILL = 0.35;
const RESTS = 0.4;

/** What the air does to a kite, N. `air`: the wind it feels, m/s; `out`: the way its line leads up to it. */
export function airOn(d: KiteDef, air: Vec, full: number, out: Vec): Vec {
  const u = len(air);
  if (u < 1e-3) return v3();
  const q = (0.6 * d.area * u) / (1 + (u / BENDS) ** 2);
  const way = scale(air, 1 / u);
  const nose = addScaled(v3(0, 1, 0), out, LEANS);
  const up = norm(addScaled(nose, way, -dot(nose, way)));
  return add(scale(air, q * lerp(TUMBLE, d.drag, full)), scale(up, q * u * d.lift * full));
}
/** So much paper moves a lot of air along with it, which makes it sluggish but no heavier. It turns the way the view draws it. */
export function rig(b: RAPIER.RigidBody, kind: KiteKind): void {
  const { kg } = cargoDef(kind);
  const { air } = KITES[kind];
  b.lockRotations(true, false);
  b.setAdditionalMass(air, false);
  b.setGravityScale(kg / (kg + air), false);
}
/** The wind that a thing feels at a place when it moves like that. */
export function windOn(w: Pick<World, 'time' | 'sky'>, p: Vec, v: Vec): Vec {
  const by = wind(p.x, p.y, p.z, w.time, w.sky);
  return v3(by.x - v.x, -v.y, by.z - v.z);
}
export const lineOf = (w: World, id: number): Rope | undefined => w.ropes.get(w.kites.get(id)?.rope ?? 0);

/** The air carries every kite that nobody has in the arms. Before the ropes pull. */
export function stepKites(w: World, dt: number): void {
  for (const k of w.kites.values()) {
    const it = w.items.get(k.id);
    const b = w.itemBody(k.id);
    if (!it || !b) {
      w.kites.delete(k.id);
      continue;
    }
    if (it.held !== undefined || it.fixed) {
      Object.assign(k, { full: 0, still: 0, up: false });
      continue;
    }
    const at = b.translation();
    const v = b.linvel();
    const r = lineOf(w, k.id);
    const from = r && farEnd(w, r);
    // Wet paper does not fly.
    const dry = at.y > 0.1;
    k.full = clamp(k.full + (r && r.pull > TIGHT && dry ? FILLS : -SPILLS) * dt, 0, 1);
    k.still = k.full < 0.2 && len(v) < STILL ? k.still + dt : 0;
    k.up = k.still < RESTS;
    if (!dry || (!k.up && !r?.pull)) continue;
    const d = KITES[k.kind];
    const air = windOn(w, at, v);
    const m = b.mass();
    // A light thing goes along with the air within a few steps. In one it must not get faster than that.
    const most = Math.max(1, (1.2 * d.area * len(air) * dt) / m);
    b.applyImpulse(scale(airOn(d, air, k.full * (1 - SOAKED * w.sky.rain), from ? norm(sub(at, from)) : v3()), dt / most), true);
  }
}

/** The five notes of the bells over two octaves, 0 the deepest: the more line is out, the deeper a flute on it sings. */
export const NOTES = 10;
export const noteOf = (line: number): number => NOTES - 1 - (Math.floor(Math.max(0, line - 6) / 8) % NOTES);
/** Air past a flute that makes it sing, m/s. */
export const SINGS = 4;
const HALVES = [0, 2, 4, 7, 9] as const;
/** Two notes that go together: a third, a fourth or a fifth apart in whatever octave. */
export function chimes(a: number, b: number): boolean {
  return Math.abs(HALVES[a % 5] - HALVES[b % 5]) >= 3;
}
