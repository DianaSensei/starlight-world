import type { ConView, Mirror } from '@starlight/net';
import { add, clamp, dot, localCentre, rotate, scale, smoothstep, sub, v3, type Part, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { Spring, Swing, wrap } from './calm';
import type { Eye } from './camera';
import type { Below } from './pilot';

export interface Ride {
  con: ConView;
  part: number;
  /** How far the camera keeps away, m. */
  size: number;
}

/** The mouse has to rest so long before the view turns by itself, s, and it takes so long to get going. */
const RESTS = 2.4;
const EASES = 1.2;
/** The view turns behind a machine no faster than this, rad/s, and not at all for less than so much, rad; down to look below at this speed. */
const TURNS = 0.9;
const SWERVES = 0.08;
const TILTS = 0.8;
/** A machine that turns so fast, rad/s, and gets ahead no faster than this, m/s, turns on the spot; the lens goes over to its middle in about this time, s. */
const SPINS = [0.5, 1.2] as const;
const STAYS = [0.6, 2] as const;
const SETTLES = 0.5;
/** How strongly the view may turn by itself after the mouse has rested for so long, 0..1. */
export const ease = (idle: number): number => smoothstep(RESTS, RESTS + EASES, idle);

/** The machine this player sits in: which one it is, how fast it goes, and the view from its seat. */
export class Riding {
  /** Of the seat, m/s. */
  speed = 0;
  /** How much of that goes the way the seat looks or back: on a cart that turns on the spot the seat goes round fast, and yet nowhere. */
  private going = 0;
  /** Where the seat looks to, rad, how fast that turns, rad/s, and how much of a turn on the spot it is, 0..1. */
  private heading = 0;
  private spin = 0;
  private readonly round = new Spring(0);
  /** Where the flying machine would come down. */
  drop: Below | null = null;
  private seat: { con: number; part: number } | null = null;
  private last: Vec | null = null;
  private peeking = false;
  /** Since sitting down, s. */
  private sat = 0;
  private readonly swing = new Swing();
  private readonly tilt = new Swing();

  constructor(private readonly eye: Eye) {}

  forget(): void {
    this.seat = null;
  }
  /** Id of that machine, below 0 on foot. */
  get on(): number {
    return this.seat?.con ?? -1;
  }

  /** `idle`: the mouse has rested for so long, s; `down`: coming down is asked for. */
  frame(m: Mirror, seated: boolean, me: Vec, idle: number, down: boolean, dt: number): Ride | null {
    this.sat = seated ? this.sat + dt : 0;
    if (!seated) {
      this.seat = null;
      this.speed = this.going = this.spin = 0;
      this.round.put(0);
      this.eye.hub = scale(this.eye.hub, Math.exp((-3 * dt) / SETTLES));
      return null;
    }
    let c = this.seat ? m.cons.get(this.seat.con) : undefined;
    let part = c?.byId.get(this.seat?.part ?? 0);
    if (!c || !part) {
      let best = 1.4;
      for (const x of m.cons.values()) for (const p of x.parts) if (p.kind === 'seat') {
        const a = partPose(x, p).p;
        const d = Math.hypot(a.x - me.x, a.y - me.y, a.z - me.z);
        if (d < best) {
          best = d;
          c = x;
          part = p;
        }
      }
      if (!c || !part) return null;
      this.seat = { con: c.id, part: part.id };
    }
    const pose = partPose(c, part);
    const { last, eye } = this;
    const v = last && dt > 0 ? Math.hypot(pose.p.x - last.x, pose.p.y - last.y, pose.p.z - last.z) / dt : 0;
    const f = rotate(pose.q, v3(0, 0, 1));
    if (v < 90) {
      const soon = Math.min(1, dt * 5);
      this.speed += (v - this.speed) * soon;
      this.going += ((last && dt > 0 ? Math.abs(dot(sub(pose.p, last), f)) / dt : 0) - this.going) * soon;
      const to = Math.atan2(f.x, f.z);
      this.spin += ((last && dt > 0 ? Math.abs(wrap(to - this.heading)) / dt : 0) - this.spin) * soon;
      this.heading = to;
    }
    // Round and round with the seat the lens would go in circles: it stays over the middle of the machine instead.
    const round = this.round.to(smoothstep(...SPINS, this.spin) * (1 - smoothstep(...STAYS, this.going)), SETTLES, dt);
    const off = round > 1e-3 ? sub(this.middle(c, part), pose.p) : v3();
    eye.hub = v3(off.x * round, 0, off.z * round);
    this.last = pose.p;
    // The view swings behind the machine when the mouse has rested for a good while: whoever looks aside on purpose is left alone.
    // Nor does it run after a machine that turns on the spot: that goes round faster than the view may, which would sway to and fro.
    // In a seat with a wall right behind the lens it swings too: there is nothing to see but that wall.
    const eager = ease(idle) * Math.max(smoothstep(1, 4.5, this.going), eye.squeezed * (1 - round));
    if (eager > 0) {
      let d = Math.atan2(f.x, f.z) - eye.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      // Somebody who looks back on purpose goes on doing so. Who got in from the front and has not touched the mouse since does not mean to.
      if (Math.abs(d) < 2.4 || idle > this.sat) {
        // Small swerves are not worth a turn.
        eye.yaw += this.swing.step(Math.sign(d) * Math.max(0, Math.abs(d) - SWERVES), dt, TURNS * eager, 1.7);
        // Up and down stays as the player has it, unless the way ahead is out of the picture.
        eye.pitch += (clamp(eye.pitch, -0.55, -0.08) - eye.pitch) * Math.min(1, dt * 1.2 * eager);
      } else this.swing.rest();
    } else this.swing.rest();
    this.peek(idle, down, dt);
    let r = 0;
    for (const p of c.parts) r = Math.max(r, Math.hypot(p.x - part.x, p.y - part.y, p.z - part.z) * 0.5);
    return { con: c, part: part.id, size: clamp(r * 0.8 + 1.2, 1.5, 9) };
  }
  /** The middle of the part of the machine that the seat is fixed to. */
  private middle(c: ConView, seat: Part): Vec {
    const body = c.bodies.get(seat.g);
    if (!body) return partPose(c, seat).p;
    const own = c.parts.filter((p) => p.g === seat.g);
    return add(body.p, rotate(body.q, scale(own.reduce((a, p) => add(a, localCentre(p)), v3()), 1 / own.length)));
  }
  /** Coming down, the view tips over so the pilot sees what is below, and rights itself afterwards. */
  private peek(idle: number, down: boolean, dt: number): void {
    const { eye } = this;
    if (idle < 0.4 || !(this.peeking || (this.drop && down))) this.tilt.rest();
    if (idle < 0.4) this.peeking = false;
    else if (this.drop && down) {
      this.peeking = true;
      eye.pitch += this.tilt.step(-1.12 - eye.pitch, dt, TILTS, 2.4);
    } else if (this.peeking) {
      eye.pitch += this.tilt.step(-0.3 - eye.pitch, dt, TILTS, 2.4);
      this.peeking = eye.pitch < -0.36;
    }
  }
}
