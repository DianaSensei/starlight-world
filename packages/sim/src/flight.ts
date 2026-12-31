import type { Part } from './construct';
import { DIRS } from './grid';
import type { Body, Controls, Machine } from './machine';
import { addScaled, clamp, cross, dot, norm, rotate, scale, sub, v3, type Vec } from './math';

const G = 9.81;
/** Share of the way to a new lean taken in one step: about a quarter of a second. */
const SWING = 0.07;
/** Lean for each m/s it is too fast with nobody pushing the stick, rad. */
const BRAKES = 0.2;
/** A tap on the stick moves the spot the machine stays over: by so many metres for each second of it, and never further ahead than LEAD, m. */
const NUDGE = 5;
const LEAD = 1.6;
/** Slower than this it hovers, and as long as it is not faster than that after a push it was only a tap, m/s. */
const HOVERS = 0.8;
const TAPPED = 1.5;

/** What is left of the way to a tapped spot so that it is no further ahead than LEAD, as a share. */
const reach = (to: Vec): number => Math.min(1, LEAD / Math.max(Math.hypot(to.x, to.z), 1e-3));

/** Solves a 3x3 system by Cramer's rule. */
function solve3(m: number[], b: number[]): [number, number, number] {
  const [a, c, d, e, f, g, h, i, j] = m;
  const det = a * (f * j - g * i) - c * (e * j - g * h) + d * (e * i - f * h);
  if (Math.abs(det) < 1e-9) return [b[0] / Math.max(a, 1e-3), 0, 0];
  const x = (b[0] * (f * j - g * i) - c * (b[1] * j - g * b[2]) + d * (b[1] * i - f * b[2])) / det;
  const y = (a * (b[1] * j - g * b[2]) - b[0] * (e * j - g * h) + d * (e * b[2] - b[1] * h)) / det;
  const z = (a * (f * b[2] - b[1] * i) - c * (e * b[2] - b[1] * h) + b[0] * (e * i - f * h)) / det;
  return [x, y, z];
}

/** What the balancing gyro remembers between steps. */
export class FlightComputer {
  /** Altitude to hold; undefined on the ground. */
  private hold?: number;
  /** Steady lean against the wind, world space. */
  private trim: Vec = v3();
  /** Weight on the deck it has learned about, kg. */
  private extra = 0;
  private maxed = false;
  /** Lean it is told to take right now, world space: it swings over to a new one instead of jumping. */
  private lean: Vec = v3();
  /** Share of the full lean it can afford, 0 to 1: less when the fans run at their limit and it still sinks. */
  private give = 1;
  /** Spot it stays over while nobody pushes the stick. */
  private spot?: Vec;
  /** Where the push on the stick points to, if it turns out to be only a tap. */
  private tapped?: Vec;

  /** Ground speed to aim for: where the stick points, or back to the spot it was left over. */
  private steer(c: Controls, com: Vec, v: Vec, fw: Vec, dt: number, goods?: Vec): Vec {
    const speed = Math.hypot(v.x, v.z);
    const slow = speed < HOVERS;
    if (Math.abs(c.fwd) > 0.1) {
      const from = this.tapped ?? this.spot ?? (slow ? v3(com.x, 0, com.z) : undefined);
      const to = from && sub(addScaled(from, fw, c.fwd * NUDGE * dt), com);
      // Once it has passed that itself the push is no tap: it would come back for it.
      this.tapped = to && speed < TAPPED && dot(to, fw) * c.fwd > 0 ? v3(com.x + to.x * reach(to), 0, com.z + to.z * reach(to)) : undefined;
      this.spot = undefined;
      return scale(fw, c.fwd * 9);
    }
    // A heavy machine has hardly begun to lean when a tap is over: it still goes where that pointed.
    if (this.tapped) this.spot = this.tapped;
    this.tapped = undefined;
    if (goods) this.spot = v3(com.x + goods.x, 0, com.z + goods.z);
    else if (!this.spot && slow) this.spot = v3(com.x, 0, com.z);
    if (!this.spot) return v3();
    const back = v3(this.spot.x - com.x, 0, this.spot.z - com.z);
    const far = Math.hypot(back.x, back.z);
    // Blown or pushed far off: a new spot will do.
    if (far > 4) this.spot = undefined;
    return scale(back, Math.min(0.5, 1.4 / Math.max(far, 1e-3)));
  }

  /** Shares lift between upward fans like a real multicopter: total thrust and tilt torque at the same time. */
  fly(m: Machine, up: Part[], c: Controls, body: Body, dt: number): void {
    const v = body.linvel();
    const w = body.angvel();
    const q = body.rotation();
    if (c.act > 0 && this.hold === undefined) this.hold = body.translation().y;
    const grounded = this.hold === undefined;
    for (const p of up) m.effort.set(p.id, 0);
    if (grounded) {
      this.extra = 0;
      this.trim = v3();
      this.lean = v3();
      this.give = 0;
      this.spot = undefined;
      this.tapped = undefined;
      return;
    }
    let com = v3();
    let mass = 0;
    for (const b of [...m.bodies.values(), ...m.env.cargo(m.con.id)]) {
      const kg = b.mass();
      com = addScaled(com, b.worldCom(), kg);
      mass += kg;
    }
    com = scale(com, 1 / mass);
    const lift = m.lifters.length * 440;
    // Comes down slower and slower near the ground.
    const room = com.y - m.env.surface(com.x, com.y, com.z);
    // Coming down with an empty clamp it slides over the goods below, and waits above them until they fit.
    const goods = c.down > 0 && Math.abs(c.fwd) < 0.1 ? c.over ?? m.env.below(m) : undefined;
    const beside = goods && goods.y > -1.6 && Math.hypot(goods.x, goods.z) > 0.25;
    const vy = c.act > 0 ? 3.4 : c.down > 0 && !beside ? -clamp((room - 1.5) * 0.7, 0.8, 2.8) : 0;
    if (vy) this.hold = com.y;
    else if (Math.abs(this.hold! - com.y) > 4) this.hold = com.y;
    const climb = vy || clamp((this.hold! - com.y) * 1.2, -1.5, 1.5);
    const upv = rotate(q, { x: 0, y: 1, z: 0 });
    const f = m.dirOf(up[0], m.seatForward);
    const fw = norm(v3(f.x, 0, f.z));
    const rt = v3(-fw.z, 0, fw.x);
    // Lean to reach the asked ground speed, and lean back to stop.
    const go = this.steer(c, com, v, fw, dt, goods);
    const miss = dot(go, fw) - dot(v, fw);
    const sideV = dot(v, rt) - dot(go, rt);
    // Slow part of the lean: learns to stand against a steady wind.
    // It only learns close to the wanted speed and with its full lean, or it would overshoot after every push of the stick.
    const mf = Math.abs(miss) < 2.5 ? miss : 0;
    const more = v3(fw.x * mf - rt.x * sideV, 0, fw.z * mf - rt.z * sideV);
    const learn = this.give < 1 && dot(more, this.trim) > 0 ? 0 : 0.0011;
    this.trim = v3(clamp(this.trim.x + more.x * learn, -0.22, 0.22), 0, clamp(this.trim.z + more.z * learn, -0.22, 0.22));
    // Never lean further than the spare thrust can carry.
    const need = ((mass + Math.max(0, this.extra)) * G - lift) / (up.length * 125 * Math.pow(m.served, 2 / 3) + 1e-6);
    // Height comes before going anywhere: with the fans at their limit and still sinking, or pressed to the ground by its own lean, it stands up straight.
    const short = Math.min(climb - 0.3, 0.3) - v.y;
    this.give = clamp(this.give + (this.maxed && short > 0 ? -0.015 * Math.min(1, short) : 0.015), 0, 1);
    const sink = clamp((Math.min(climb, 0) - v.y - 0.4) / 1.4, 0, 1);
    const max = clamp(Math.sqrt(Math.max(0, 1 / (need * need + 1e-6) - 1)) * 0.8, 0.04, 0.42) * (1 - 0.85 * sink) * this.give;
    // Over a spot it answers quicker: small corrections cost no lift. And whoever lets go wants to stop.
    const firm = this.spot ? 0.2 : Math.abs(c.fwd) > 0.1 ? 0.07 : BRAKES;
    const ahead = clamp(miss * firm + dot(this.trim, fw), -max, max);
    const aside = clamp(-sideV * firm + dot(this.trim, rt), -max * 0.8, max * 0.8);
    // Full swings from one side to the other cost all the lift, so a hasty stick is smoothed out.
    const swing = this.spot ? 0.25 : SWING;
    this.lean = v3(this.lean.x + (fw.x * ahead + rt.x * aside - this.lean.x) * swing, 0, this.lean.z + (fw.z * ahead + rt.z * aside - this.lean.z) * swing);
    const goal = norm(v3(this.lean.x, 1, this.lean.z));
    const e = cross(upv, goal);
    // Goods lying loose on the deck are felt as a climb that comes out too slow.
    if (!this.maxed) this.extra = clamp(this.extra + clamp(climb - v.y, -1, 1) * 0.35, -mass * 0.2, mass);
    const thrust = Math.max(0, (mass * (G + (climb - v.y) * 2.2) + this.extra * G - lift) / Math.max(0.55, upv.y));
    const inertia = mass * 0.9;
    let tx = (e.x * 16 - w.x * 5.5) * inertia;
    let tz = (e.z * 16 - w.z * 5.5) * inertia;
    // Balloons tied off centre pull the craft round; the fans hold against that.
    for (const p of m.lifters) {
      const at = m.posOf(p);
      tx += (at.z - com.z) * 440;
      tz -= (at.x - com.x) * 440;
    }
    // Least-norm split: rows are thrust, torque about x, torque about z.
    const rows = up.map((p) => {
      const r = sub(m.posOf(p), com);
      const d = m.dirOf(p, DIRS[p.dir]);
      const t = cross(r, d);
      return [d.y, t.x, t.z];
    });
    const a = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const r of rows) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) a[i * 3 + j] += r[i] * r[j];
    a[0] += 1e-3;
    a[4] += 0.02;
    a[8] += 0.02;
    // Balance goes first: with too little power left the craft climbs slower, it does not tip over.
    const push = solve3(a, [thrust, 0, 0]);
    const lean3 = solve3(a, [0, tx, tz]);
    const mix = (r: number[], l: number[]): number => (r[0] * l[0] + r[1] * l[1] + r[2] * l[2]) / 125;
    const even = rows.map((r) => mix(r, push));
    const tilt = rows.map((r) => clamp(mix(r, lean3), -0.5, 0.5));
    let k = 1;
    for (let i = 0; i < up.length; i++) if (even[i] > 0.01) k = Math.min(k, Math.max(0.3, (1 - tilt[i]) / even[i]));
    this.maxed = k < 1;
    for (let i = 0; i < up.length; i++) m.effort.set(up[i].id, clamp(even[i] * k + tilt[i], 0, 1));
    // Rotor drag turns the craft.
    const yawRate = -c.turn * 1.5;
    body.applyTorqueImpulse(v3(0, clamp((yawRate - w.y) * inertia * 1.5, -260, 260) / 60, 0), true);
    // While it waits beside the goods the wind would push it further away with its fans off.
    if (c.down > 0 && !beside && com.y - m.env.surface(com.x, com.y, com.z) < 1.6 && Math.abs(v.y) < 0.4) this.hold = undefined;
  }
}
