import { add, addScaled, clamp, cross, dot, lerp, norm, qConj, qMul, ROPE_MAX, rotate, scale, sub, v3, type Quat, type Vec } from '@starlight/sim';

/** Radius of the rope on a wheel; from the middle of the cell to the eye that a pulley hangs from, and from there to its axle, metres. */
const WHEEL = 0.14;
const EYE = 0.2;
const HOOK = 0.21;
/** A block leans over at most this far from the way it is fixed on: cosine. */
const LEAN = 0.5;
/** Radius of the first turns of rope on a drum, metres, and how much thicker they lie with much and with little on it. */
const DRUM = 0.1;
const FULL = 1.7;
const EMPTY = 0.8;
const DOWN = v3(0, -1, 0);

/** How the turning piece of a part stands, in the frame of the part: the block of a pulley with its wheel, or a drum. */
export interface GearPose {
  p: Vec;
  q: Quat;
  /** Turn of the wheel or the drum, radians, and how thick rope lies on a drum. */
  a: number;
  k: number;
}
/** Where the rope comes to it and where it leaves, in the world. */
export interface Lead {
  into: Vec;
  out: Vec;
}
interface Swivel {
  /** Which way the rope pulls the block, and its axle. */
  u: Vec;
  x: Vec;
  /** How far along the rope it is, and how much rope has run over it, both smoothly, metres. */
  s: number;
  ran: number;
  a: number;
}
interface Place {
  p: Vec;
  q: Quat;
}

/** Rotation whose X and Y axes are these two unit vectors. */
function frame(x: Vec, y: Vec): Quat {
  const z = cross(x, y);
  const t = x.x + y.y + z.z;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return { x: (y.z - z.y) / s, y: (z.x - x.z) / s, z: (x.y - y.x) / s, w: s / 4 };
  }
  if (x.x > y.y && x.x > z.z) {
    const s = Math.sqrt(1 + x.x - y.y - z.z) * 2;
    return { x: s / 4, y: (y.x + x.y) / s, z: (z.x + x.z) / s, w: (y.z - z.y) / s };
  }
  if (y.y > z.z) {
    const s = Math.sqrt(1 + y.y - x.x - z.z) * 2;
    return { x: (y.x + x.y) / s, y: s / 4, z: (z.y + y.z) / s, w: (z.x - x.z) / s };
  }
  const s = Math.sqrt(1 + z.z - x.x - y.y) * 2;
  return { x: (z.x + x.z) / s, y: (z.y + y.z) / s, z: s / 4, w: (x.y - y.x) / s };
}
/** The part of a vector across another one, as a unit vector; `or` where there is none. */
function across(v: Vec, u: Vec, or: Vec): Vec {
  const w = addScaled(v, u, -dot(v, u));
  return Math.hypot(w.x, w.y, w.z) > 1e-3 ? norm(w) : or;
}
/** A block may not turn into what it is fixed on. */
function lean(u: Vec, y: Vec): Vec {
  if (dot(u, y) >= LEAN) return u;
  const side = across(u, y, v3());
  return side.x || side.y || side.z ? add(scale(y, LEAN), scale(side, Math.sqrt(1 - LEAN * LEAN))) : y;
}
/** Place of a wheel that a rope touches on the way to a point. */
function tangent(w: Vec, to: Vec, x: Vec, side: number): Vec {
  const e = norm(sub(to, w));
  const c = Math.min(0.95, WHEEL / Math.max(1e-3, Math.hypot(to.x - w.x, to.y - w.y, to.z - w.z)));
  return addScaled(addScaled(w, e, c * WHEEL), norm(cross(e, x)), side * Math.sqrt(1 - c * c) * WHEEL);
}
function posed(part: Place, w: Vec, x: Vec, u: Vec, a: number): GearPose {
  const back = qConj(part.q);
  return { p: rotate(back, sub(w, part.p)), q: qMul(back, frame(x, u)), a, k: 1 };
}
const level = (u: Vec): Vec => across(v3(1, 0, 0), u, v3(0, 0, 1));

/** A pulley without a rope hangs down as far as it can. */
export function idle(q: Quat): GearPose {
  const y = rotate(q, v3(0, 1, 0));
  const u = lean(DOWN, y);
  return posed({ p: v3(), q }, addScaled(scale(y, -EYE), u, HOOK), level(u), u, 0);
}

/** News comes in steps: goes on towards it, and at once where it is far off. */
const glide = (from: number, to: number, dt: number): number => from + (to - from) * (Math.abs(to - from) > 1.5 ? 1 : 1 - Math.exp(-14 * dt));

/** Blocks and drums that ropes run over: they turn to where the rope pulls, and as fast as it runs. */
export class Gears {
  /** By part, for whoever draws the parts. */
  readonly poses = new Map<number, GearPose>();
  private readonly swivels = new Map<number, Swivel>();
  private readonly used = new Set<number>();

  /** Before all ropes are drawn, and after that. */
  begin(): void {
    this.used.clear();
  }
  end(): void {
    for (const id of this.swivels.keys()) if (!this.used.has(id)) this.swivels.delete(id);
    for (const id of this.poses.keys()) if (!this.used.has(id)) this.poses.delete(id);
  }

  /** How far along its rope this pulley or drum is, without the steps in which the news comes. */
  smooth(id: number, s: number, dt: number): number {
    const g = this.swivels.get(id);
    return g ? glide(g.s, s, dt) : s;
  }

  /** A rope runs over the pulley from one point to another; `run` is how much of it already has, metres. */
  pulley(id: number, part: Place, from: Vec, to: Vec, s: number, run: number, dt: number): Lead {
    this.used.add(id);
    const old = this.swivels.get(id);
    const y = rotate(part.q, v3(0, 1, 0));
    const eye = addScaled(part.p, y, -EYE);
    const near = addScaled(eye, old?.u ?? lean(DOWN, y), HOOK);
    const [d1, d2] = [norm(sub(from, near)), norm(sub(to, near))];
    const pull = lean(norm(add(add(d1, d2), scale(DOWN, 0.12))), y);
    const u = old ? norm(add(old.u, scale(sub(pull, old.u), 1 - Math.exp(-14 * dt)))) : pull;
    const w = addScaled(eye, u, HOOK);
    // The axle stands across both ways of the rope. Where they are nearly one line the block stays as it is.
    const c = cross(d1, d2);
    const sharp = Math.hypot(c.x, c.y, c.z);
    const want = across(sharp > 0.04 ? c : (old?.x ?? c), u, level(u));
    const was = old ? across(old.x, u, want) : want;
    const off = Math.atan2(dot(cross(was, want), u), dot(was, want));
    const turn = off * (1 - Math.exp(-10 * dt));
    const x = norm(add(scale(was, Math.cos(turn)), scale(cross(u, was), Math.sin(turn))));
    const ran = old ? glide(old.ran, run, dt) : run;
    const a = (old?.a ?? 0) + (ran - (old?.ran ?? ran)) / WHEEL;
    this.swivels.set(id, { u, x, s, ran, a: a % (Math.PI * 2) });
    this.poses.set(id, posed(part, w, x, u, a));
    return { into: tangent(w, from, x, 1), out: tangent(w, to, x, -1) };
  }

  /** Rope of this length leaves a drum for a point; the rest of it is wound up. */
  drum(id: number, part: Place, to: Vec, free: number, dt: number): Vec {
    this.used.add(id);
    const old = this.swivels.get(id);
    const [x, y] = [rotate(part.q, v3(1, 0, 0)), rotate(part.q, v3(0, 1, 0))];
    const k = lerp(FULL, EMPTY, clamp(free / ROPE_MAX, 0, 1));
    const d = norm(sub(to, part.p));
    const n = across(cross(x, d), x, y);
    const top = dot(n, y) < 0 ? -1 : 1;
    const s = this.smooth(id, free, dt);
    // It comes off the upper side, whichever way it goes.
    const a = (old?.a ?? 0) + (((old?.s ?? s) - s) / (DRUM * k)) * top;
    this.swivels.set(id, { u: y, x, s, ran: s, a: a % (Math.PI * 2) });
    this.poses.set(id, { p: v3(), q: { x: 0, y: 0, z: 0, w: 1 }, a, k });
    // Along the drum it is led to where it goes, as far as its rims.
    return addScaled(addScaled(part.p, n, top * DRUM * k), x, clamp(dot(sub(to, part.p), x) * 0.2, -0.12, 0.12));
  }
}
