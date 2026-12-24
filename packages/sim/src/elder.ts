import type RAPIER from '@dimforge/rapier3d-compat';
import { breathe, newDive } from './dive';
import { PUFFS } from './food';
import type { Game } from './game';
import { ELDER_BIT, GROUPS, type Machine } from './machine';
import { add, clamp, qAxis, qConj, qMul, qYaw, rotate, smoothstep, sub, v3, type Quat, type Vec } from './math';
import type { Player } from './players';
import { TAUT } from './rope';
import type { World } from './world';

/*
 * The old turtle of these waters swims the same round all day: it rests off the beach of the market, glides over the
 * corals, rests off the fishing village and dives through the kelp on its way back. Where it is follows from the clock
 * alone, so nothing about it is sent or saved. Whoever stands on its shell comes along.
 */

/** One round, and each of the two rests, seconds. Nine rounds make a day. */
export const ELDER_LAP = 160;
export const ELDER_REST = 18;
/** Half the shell: across, up and along, metres. */
export const SHELL = v3(1.04, 0.5, 1.32);
/** The middle of the shell while it swims at the surface: the top stays dry. */
const AFLOAT = -0.13;
/** Speeding up and slowing down around a rest, seconds. */
const EASE = 5;

/** The way: where, and how far below the surface. It turns between the rocks and passes through bubbles that rise from the bed. */
const WAY: readonly (readonly [x: number, z: number, deep: number])[] = [
  [55.8, -2.2, 0], [58, 3.5, 0], [62.6, 9, 0], [66, 15.6, 1.2], [70.1, 20.4, 2.5], [76, 20.9, 2.6], [80.4, 23.2, 2.7], [82.5, 27.6, 3], [84.2, 33, 2], [86.6, 41, 0], [87.6, 50, 0], [87, 59, 3.4], [86.6, 72, 3.4], [89, 79.5, 0.6],
  [97, 83.6, 0], [94.5, 91.5, 0], [86, 96, 0], [74, 99, 2.4], [63, 100, 4.8], [57.6, 100.2, 5], [48, 101.6, 5], [41, 103, 4.7], [34, 104.6, 4.9], [27.5, 101.8, 4], [25.6, 95.6, 1.2], [29.5, 90.4, 0], [38, 87, 0], [50, 82, 0], [61, 73, 0], [68.6, 63.5, 1], [73, 54, 3.4], [74, 45, 2.6], [72, 37, 0], [69.4, 29, 0], [68, 19, 0], [69.4, 8, 0], [70, -1, 0], [66.4, -7.6, 0], [60, -7.8, 0],
];
/** The stop on the way out, in the list above. */
const FAR_STOP = 14;

interface Stretch {
  x: number;
  y: number;
  z: number;
  /** Metres from the first stop. */
  s: number;
}
const FINE = 16;
/** The way, drawn as a smooth curve and measured. */
const LINE: readonly Stretch[] = (() => {
  const n = WAY.length;
  const out: Stretch[] = [];
  const bend = (a: number, b: number, c: number, d: number, f: number): number => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3);
  let s = 0;
  for (let i = 0; i < n * FINE; i++) {
    const k = Math.floor(i / FINE);
    const f = (i % FINE) / FINE;
    const [a, b, c, d] = [WAY[(k + n - 1) % n], WAY[k], WAY[(k + 1) % n], WAY[(k + 2) % n]];
    const p = { x: bend(a[0], b[0], c[0], d[0], f), y: AFLOAT - b[2] - (c[2] - b[2]) * smoothstep(0, 1, f), z: bend(a[1], b[1], c[1], d[1], f) };
    const o = out[i - 1];
    if (o) s += Math.hypot(p.x - o.x, p.z - o.z);
    out.push({ ...p, s });
  }
  return out;
})();
const LAST = LINE[LINE.length - 1];
/** The length of a round, and how far along it the second rest is, metres. */
export const ELDER_WAY = LAST.s + Math.hypot(LINE[0].x - LAST.x, LINE[0].z - LAST.z);
const MID = LINE[FAR_STOP * FINE].s;
/** Cruising speed: the round has to come out on time. */
export const ELDER_PACE = ELDER_WAY / (ELDER_LAP - 2 * ELDER_REST - 2 * EASE);

/** How far it has come on a leg of this length, `t` seconds after it set off. */
function gone(t: number, long: number): number {
  const all = long / ELDER_PACE + EASE;
  if (t >= all) return long;
  if (t < EASE) return (ELDER_PACE * t * t) / (2 * EASE);
  if (t > all - EASE) return long - (ELDER_PACE * (all - t) ** 2) / (2 * EASE);
  return ELDER_PACE * (t - EASE / 2);
}
/** Metres along the way at a moment of the clock. */
function along(time: number): number {
  const u = ((time % ELDER_LAP) + ELDER_LAP) % ELDER_LAP;
  const leg = MID / ELDER_PACE + EASE;
  return u < ELDER_REST + leg ? gone(Math.max(0, u - ELDER_REST), MID) : MID + gone(Math.max(0, u - 2 * ELDER_REST - leg), ELDER_WAY - MID);
}
function on(s: number): Vec {
  s = ((s % ELDER_WAY) + ELDER_WAY) % ELDER_WAY;
  let [lo, hi] = [0, LINE.length];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (LINE[m].s <= s) lo = m;
    else hi = m;
  }
  const a = LINE[lo];
  const b = LINE[hi % LINE.length];
  const f = (s - a.s) / ((hi === LINE.length ? ELDER_WAY : b.s) - a.s);
  return v3(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f);
}

export interface ElderPose {
  p: Vec;
  q: Quat;
  yaw: number;
  /** m/s. */
  speed: number;
}
/** Where the old turtle is at a moment of the clock. */
export function elderAt(time: number): ElderPose {
  const s = along(time);
  const p = on(s);
  const [a, b, c] = [on(s - 1.1), on(s + 1.1), on(s + 3.2)];
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  const next = Math.atan2(c.x - p.x, c.z - p.z) - yaw;
  // At the end of a round the metres start again.
  const speed = Math.max(0, along(time + 0.05) - along(time - 0.05)) / 0.1;
  const go = speed / ELDER_PACE;
  p.y += 0.03 * Math.sin(time * 1.3) * smoothstep(-1, AFLOAT, p.y);
  // Nose down on the way down, and into a bend like a bird.
  const lean = clamp(-Math.atan2(Math.sin(next), Math.cos(next)) * 0.35, -0.2, 0.2) * go;
  const q = qMul(qYaw(yaw), qMul(qAxis(v3(1, 0, 0), -Math.atan2(b.y - a.y, 2.2) * 0.8), qAxis(v3(0, 0, 1), lean + 0.02 * Math.sin(time * 0.9))));
  return { p, q, yaw, speed };
}

/** Height of the shell over its middle, from above; below zero past its rim. */
const dome = (x: number, z: number): number => SHELL.y * Math.sqrt(Math.max(0, 1 - (x / SHELL.x) ** 2 - (z / SHELL.z) ** 2));
/** The top of the shell this deep is under water, and whoever is on it has to hold on. */
const UNDER = 0.12 - SHELL.y;
/** The middle of a bean over the shell it holds on to, metres. */
const SIT = 0.46;
/** Seconds of air at which it lets go: enough to come up. */
const SPARE = 2.5;

/** A bean that holds on to the shell under water: where, how high over it, and since when. */
export interface Ride {
  x: number;
  z: number;
  h: number;
  at: number;
}

/** The turtle as a thing one can stand on. */
export class Elder {
  readonly body: RAPIER.RigidBody;
  now: ElderPose;
  /** Who has just come up again with it. */
  up: Player[] = [];

  constructor(R: typeof RAPIER, phys: RAPIER.World, time: number) {
    this.now = elderAt(time);
    const { p, q } = this.now;
    this.body = phys.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y, p.z).setRotation(q));
    const hull: number[] = [];
    for (const u of [0, 0.35, 0.62, 0.82, 0.95, 1]) for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      hull.push(Math.cos(a) * u * SHELL.x, SHELL.y * Math.sqrt(1 - u * u), Math.sin(a) * u * SHELL.z, Math.cos(a) * u * SHELL.x * 0.9, -0.25 * Math.sqrt(1 - u * u), Math.sin(a) * u * SHELL.z * 0.9);
    }
    const shell = R.ColliderDesc.convexHull(new Float32Array(hull)) ?? R.ColliderDesc.cuboid(SHELL.x * 0.8, SHELL.y * 0.8, SHELL.z * 0.8);
    phys.createCollider(shell.setFriction(0.9).setCollisionGroups(GROUPS.solid >>> 0).setSolverGroups(((ELDER_BIT << 16) | 0xffff) >>> 0), this.body);
    phys.createCollider(R.ColliderDesc.ball(0.26).setTranslation(0, 0.08, SHELL.z + 0.28).setFriction(0.5).setCollisionGroups(GROUPS.solid >>> 0).setSolverGroups(((ELDER_BIT << 16) | 0xffff) >>> 0), this.body);
  }
  /** Where it will be after the next step of the engine. */
  step(time: number): void {
    const was = this.now.p;
    this.now = elderAt(time);
    const { p, q } = this.now;
    // Somebody turned the clock: it is simply there, or it would sweep away all on the way.
    if (Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) > 1) {
      this.body.setTranslation(p, true);
      this.body.setRotation(q, true);
    }
    this.body.setNextKinematicTranslation(p);
    this.body.setNextKinematicRotation(q);
  }
}

/** How fast it shoves a boat aside, m/s, one that is moored, and how hard, N. What stands on deck must not slide off when the ropes catch. */
const SHOVE = 2.6;
const NUDGE = 1.2;
const MIGHT = 1800;
/** Boats that lie in its way are pushed aside, softly enough that nothing breaks. */
export function shove(w: World, dt: number): void {
  const { p, q, yaw, speed } = w.elder.now;
  if (p.y < -2) return;
  const hit = new Map<RAPIER.RigidBody, Machine>();
  w.phys.intersectionsWithShape(p, q, new w.R.Cuboid(SHELL.x * 0.85, SHELL.y * 0.8, SHELL.z), (c) => {
    const b = c.parent();
    const m = w.machines.get(w.ownerAt(c.handle) ?? -1);
    if (b?.isDynamic() && m) hit.set(b, m);
    return true;
  });
  const moored = new Set([...w.ropes.values()].flatMap((r) => [r.a, r.b].map((e) => (e?.k === 'part' ? e.c : -1))));
  for (const [b, m] of hit) {
    const at = b.worldCom();
    // Off to the side it already lies on, and a little along.
    const side = (at.x - p.x) * Math.cos(yaw) - (at.z - p.z) * Math.sin(yaw) < 0 ? -1 : 1;
    const go = 0.5 * clamp(speed, 0, 1);
    const way = v3(side * Math.cos(yaw) + go * Math.sin(yaw), 0, -side * Math.sin(yaw) + go * Math.cos(yaw));
    const v = b.linvel();
    const l = Math.hypot(way.x, way.z);
    const more = (moored.has(m.con.id) ? NUDGE : SHOVE) - (v.x * way.x + v.z * way.z) / l;
    if (more <= 0) continue;
    const k = Math.min(MIGHT * dt, m.totalMass * more) / l;
    b.applyImpulse(v3(way.x * k, 0, way.z * k), true);
  }
}

/** A swimmer who pushes against the shell pulls itself up, wherever it meets the rim. Never moves the bean by itself. */
function climb(w: World, p: Player): false {
  const { now } = w.elder;
  const { mx, mz, slow } = p.input;
  if (!p.swim || p.dive?.under || p.jumpLock > 0 || slow || Math.hypot(mx, mz) < 0.4) return false;
  const at = p.body.translation();
  const o = rotate(qConj(now.q), sub(at, now.p));
  const [dx, dz] = [now.p.x - at.x, now.p.z - at.z];
  const far = Math.hypot(dx, dz);
  // Over the head one gets up by oneself, too.
  if (Math.hypot(o.x / (SHELL.x + 1), o.z / (SHELL.z + 1.2)) < 1) p.hauled = true;
  // From the rim it is an arm's length to the middle of a bean in the water.
  if (Math.hypot(o.x / (SHELL.x + 0.5), o.z / (SHELL.z + 0.5)) > 1 || (mx * dx + mz * dz) / (Math.hypot(mx, mz) * far) < 0.2) return false;
  const [sin, cos] = [Math.sin(now.yaw) * now.speed, Math.cos(now.yaw) * now.speed];
  p.body.setLinvel(v3(sin + (dx / far) * 2.4, 4.9, cos + (dz / far) * 2.4), true);
  p.jumpLock = 0.3;
  p.spent = true;
  w.emit({ t: 'jump', at: { ...at }, who: p.id });
  return false;
}
/** This far to the rim, 0..1, the keys that brought a bean up the side still take it. */
const BRIM = 0.6;
/** The way for the feet of a bean that has just come up from the water: until its keys were let go once they do not take it down the other side. */
export function stay(w: World, p: Player, dir: Vec): Vec {
  const { now, body } = w.elder;
  const at = p.body.translation();
  const o = rotate(qConj(now.q), sub(at, now.p));
  const far = Math.hypot(o.x / SHELL.x, o.z / SHELL.z);
  if (!(dir.x || dir.z) || p.jumpWas || far > 2.4) {
    p.hauled = undefined;
    return dir;
  }
  // Still on the way up, or not yet across the middle.
  if (p.floor !== body.handle || far < BRIM) return dir;
  const [x, z] = [at.x - now.p.x, at.z - now.p.z];
  const l = Math.hypot(x, z);
  const out = (dir.x * x + dir.z * z) / l;
  return out > 0 ? v3(dir.x - (x / l) * out, 0, dir.z - (z / l) * out) : dir;
}

/** Moves a bean that holds on to the shell while the turtle dives. Any key lets go, and so does the last bit of air. */
export function stepRide(w: World, p: Player, dt: number): boolean {
  const { now, body } = w.elder;
  const was = p.ride;
  if (!was && now.p.y > UNDER) return climb(w, p);
  const { input: inp, body: b } = p;
  const d = (p.dive ??= newDive());
  const at = b.translation();
  if (now.p.y > UNDER) {
    // Up again: the feet take over.
    if (w.time - was!.at > 4) w.elder.up.push(p);
    p.ride = undefined;
    return false;
  }
  const busy = Math.hypot(inp.mx, inp.mz) > 0.15 || inp.jump || inp.drive.down > 0 || p.rope > 0 || p.leash > TAUT || !!p.haul || !!p.lift || d.gasp;
  if (busy || d.air < SPARE) {
    if (!was) return false;
    p.ride = undefined;
    if (at.y < 0.1) d.under = true;
    if (d.air < SPARE) d.gasp = true;
    return false;
  }
  const o = rotate(qConj(now.q), sub(at, now.p));
  const over = o.y - dome(o.x, o.z);
  if (!was && ((o.x / SHELL.x) ** 2 + (o.z / SHELL.z) ** 2 > 0.95 || over < 0.2 || over > 0.85)) return false;
  const r = was ?? (p.ride = { x: o.x, z: o.z, h: over, at: w.time });
  // Not on the very rim.
  const k = Math.max(1, Math.hypot(r.x / SHELL.x, r.z / SHELL.z) / 0.72);
  const slow = Math.min(1, dt * 4);
  r.x += (r.x / k - r.x) * slow;
  r.z += (r.z / k - r.z) * slow;
  r.h += (SIT - r.h) * slow;
  const to = add(now.p, rotate(now.q, v3(r.x, dome(r.x, r.z), r.z)));
  const v = sub(add(to, v3(0, r.h, 0)), at);
  const far = Math.hypot(v.x, v.y, v.z) / dt;
  const hold = Math.min(1, 12 / Math.max(1e-6, far)) / dt;
  b.setLinvel(v3(v.x * hold, v.y * hold + 9.81 * dt, v.z * hold), true);
  breathe(w, p, d, at, dt);
  d.under = false;
  p.face += Math.atan2(Math.sin(now.yaw - p.face), Math.cos(now.yaw - p.face)) * Math.min(1, dt * 3);
  p.grounded = true;
  p.floor = body.handle;
  p.swim = p.glide = p.roll = false;
  p.flown = undefined;
  p.puffs = PUFFS;
  p.air = 0;
  p.jumpWas = inp.jump;
  return true;
}

/** What the town learns from it. */
export function stepElder(g: Game): void {
  const { up } = g.world.elder;
  if (!up.length) return;
  g.discover('elder');
  if (up.length > 1) g.discover('elder2');
  g.world.elder.up = [];
}
