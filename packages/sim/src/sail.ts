import type RAPIER from '@dimforge/rapier3d-compat';
import { caught, type Jet } from './air';
import { add, addScaled, clamp, cross, dot, rotate, scale, sub, v3, type Vec } from './math';
import { localRot, type Part } from './construct';
import { isDriver } from './workshop';
import { wind } from './terrain';
import type { Climate } from './weather';

/** Cloth of one sail, m², and how high above its cell the middle of it hangs, m. */
const CLOTH = 4.3;
export const CLOTH_UP = 1.55;
/** The yard swings this far to either side, radians. */
const SWING = 1.32;
/** How fast it swings, radians a second, and how fast the cloth goes up or comes down, share a second. */
const HAUL = 1.7;
const HOIST = 1.6;
/** Half the density of air times the push of a flat sheet that faces the wind. */
const PRESS = 0.6 * 2;
/** Half the density of sea water times the blade of a rudder, 0.2 m², and what a flat blade makes of it. */
const BLADE = 0.5 * 1025 * 0.2 * 1.5;
/** Farthest the blade turns, radians. */
const HELM = 0.6;
/** The rudder is an oar as well: worked to and fro it turns a boat that lies still, or takes it along at walking pace, N. */
const SCULL = 240;
const ROW = 110;
const UP = v3(0, 1, 0);

/** Cloth up (0..1) and angle of the yard packed in one number, which is how clients are told. */
export const packTrim = (open: number, a: number): number => (open < 0.02 ? 0 : Math.round(open * 20) * 10 + 5 + clamp(a / Math.PI, -0.5, 0.5) * 9);
export function trimOf(e: number): { open: number; a: number } {
  if (e < 1) return { open: 0, a: 0 };
  const n = Math.floor(e / 10);
  return { open: n / 20, a: ((e - n * 10 - 5) / 9) * Math.PI };
}

/** Which way a sail pulls, in the frame of the machine: where the driver looks, or where the sail itself was turned to. */
export function frontOf(parts: readonly Part[], p: Part): Vec {
  return rotate(localRot(parts.find((q) => isDriver(q.kind)) ?? p), v3(0, 0, 1));
}

/** What a sail or a rudder needs of the machine it stands on. */
interface Hull {
  con: { parts: readonly Part[] };
  bodyOf(p: Part): RAPIER.RigidBody;
  posOf(p: Part): Vec;
  dirOf(p: Part, v: Vec): Vec;
  helm(p: Part): { v: number; wired: boolean };
  /** Forward or back and right or left, as the driver asks. */
  asked(): { fwd: number; turn: number };
}

/** Best angle for the yard: halfway between the way the air pushes and the way the boat should go. Straight into the wind there is none. */
export const bestTrim = (fwd: number, side: number): number => clamp(Math.atan2(side, fwd) / 2, -SWING, SWING);

/** Sails and rudders of one machine. */
export class Rigging {
  readonly parts: Part[] = [];
  private readonly set = new Map<number, { open: number; a: number }>();
  /** Heading to keep while nobody touches the helm, by rudder. */
  private readonly course = new Map<number, number>();

  step(h: Hull, effort: Map<number, number>, jets: readonly Jet[], time: number, sky: Climate, dt: number): void {
    for (const p of this.parts) effort.set(p.id, p.kind === 'sail' ? this.sail(h, p, jets, time, sky, dt) : this.rudder(h, p, dt));
  }

  private sail(h: Hull, p: Part, jets: readonly Jet[], time: number, sky: Climate, dt: number): number {
    const s = this.set.get(p.id) ?? { open: 0, a: 0 };
    this.set.set(p.id, s);
    const { v, wired } = h.helm(p);
    const want = wired ? clamp(v, 0, 1) : p.on === false ? 0 : 1;
    s.open += clamp(want - s.open, -HOIST * dt, HOIST * dt);
    const b = h.bodyOf(p);
    const mast = h.dirOf(p, UP);
    const at = addScaled(h.posOf(p), mast, CLOTH_UP);
    // Everything the air could give a sheet standing square to it, N.
    const w = wind(at.x, at.y, at.z, time, sky);
    const v0 = b.velocityAtPoint(at);
    const rel = v3(w.x - v0.x, -v0.y, w.z - v0.z);
    let air = scale(rel, PRESS * CLOTH * Math.hypot(rel.x, rel.y, rel.z));
    // A jet cannot give more than it carries, so nobody blows themselves along.
    for (const j of jets) air = addScaled(air, j.dir, caught(j, at, CLOTH));
    air = addScaled(air, mast, -dot(air, mast));
    const f0 = h.dirOf(p, frontOf(h.con.parts, p));
    const f = addScaled(f0, mast, -dot(f0, mast));
    const l = Math.hypot(f.x, f.y, f.z);
    if (l < 0.1) return 0;
    const fwd = scale(f, 1 / l);
    const side = cross(mast, fwd);
    const best = bestTrim(dot(air, fwd), dot(air, side));
    s.a += clamp(best - s.a, -HAUL * dt, HAUL * dt);
    const n = add(scale(fwd, Math.cos(s.a)), scale(side, Math.sin(s.a)));
    let push = Math.max(0, dot(air, n)) * s.open;
    // While the boat turns, the sheet is eased on every sail that would hold it back. That is what brings the bow through the wind.
    const { turn } = h.asked();
    if (turn && dot(cross(sub(at, b.worldCom()), n), mast) * turn > 0) push *= 1 - 0.9 * Math.abs(turn);
    if (push > 1 && b.isDynamic()) b.applyImpulseAtPoint(scale(n, push * dt), at, true);
    return packTrim(s.open, s.a);
  }

  private rudder(h: Hull, p: Part, dt: number): number {
    const s = this.set.get(p.id) ?? { open: 0, a: 0 };
    this.set.set(p.id, s);
    const b = h.bodyOf(p);
    const f = h.dirOf(p, frontOf(h.con.parts, p));
    const at = h.posOf(p);
    // Behind the middle of the boat the blade turns one way, before it the other.
    const c = b.worldCom();
    const aft = dot(sub(at, c), f) > 0 ? -1 : 1;
    const heading = Math.atan2(f.z, f.x);
    let v0 = clamp(h.helm(p).v, -1, 1);
    if (Math.abs(v0) > 0.05 || !h.asked().fwd) this.course.delete(p.id);
    else {
      // The tiller is lashed: it keeps the boat on the heading it had when the key came up.
      const spin = -b.angvel().y;
      if (!this.course.has(p.id) && Math.abs(spin) < 0.12) this.course.set(p.id, heading);
      const off = (this.course.get(p.id) ?? heading) - heading;
      v0 = clamp(3 * Math.atan2(Math.sin(off), Math.cos(off)) - 1.6 * spin, -1, 1);
    }
    s.a += clamp(v0 * HELM * aft - s.a, -2.5 * dt, 2.5 * dt);
    const up = h.dirOf(p, UP);
    const low = addScaled(at, up, -0.4);
    if (low.y < 0.05 && b.isDynamic()) {
      const side = cross(up, f);
      const n = add(scale(side, Math.cos(s.a)), scale(f, -Math.sin(s.a)));
      const v = b.velocityAtPoint(low);
      const speed = Math.hypot(v.x, v.z);
      const slip = -(v.x * n.x + v.z * n.z);
      const wet = clamp((0.05 - low.y) / 0.3, 0, 1);
      const oar = (SCULL * Math.sin(s.a) * clamp(2 - speed, 0, 1)) / Math.sin(HELM);
      const most = b.mass() * 6;
      const push = clamp(BLADE * speed * slip + oar, -most, most) * wet;
      const deep = v3(low.x, Math.min(low.y, c.y), low.z);
      if (Math.abs(push) > 0.5) b.applyImpulseAtPoint(scale(v3(n.x, 0, n.z), push * dt), deep, true);
      const go = clamp(h.asked().fwd, -0.7, 1);
      const pace = (v.x * f.x + v.z * f.z) * Math.sign(go);
      if (go && pace < 1.3) b.applyImpulseAtPoint(scale(v3(f.x, 0, f.z), go * ROW * clamp(1.3 - pace, 0, 1) * wet * dt), deep, true);
    }
    return s.a / HELM;
  }
}

/** Turns the blade of a rudder on the picture. */
export const helmAngle = (e: number): number => clamp(e, -1, 1) * HELM;
