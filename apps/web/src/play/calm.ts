import type { Mirror } from '@starlight/net';
import { clamp } from '@starlight/sim';

/**
 * A view that moves without the hand is what makes people sick. Whatever moves the lens by itself goes through here:
 * it sets off and arrives softly, never fast, and what only the bean does, such as a hop, does not take the lens along.
 */

/** Something that follows a goal `late` seconds behind it, and neither starts nor stops with a jerk. */
export class Spring {
  /** How fast it goes, per second. */
  v = 0;
  constructor(public at: number) {}
  to(goal: number, late: number, dt: number): number {
    const w = 2 / late;
    const k = Math.exp(-w * dt);
    const off = this.at - goal;
    const c = (this.v + w * off) * dt;
    this.at = goal + (off + c) * k;
    this.v = (this.v - w * c) * k;
    return this.at;
  }
  /** At once, for what is too far away to go there. */
  put(at: number): void {
    this.at = at;
    this.v = 0;
  }
}

/** How quickly a turn gathers speed and loses it again, rad/s². */
const GATHERS = 4;
/** Turns the view where something else wants it. */
export class Swing {
  private v = 0;
  /** `left`: so far still to go, rad; `most`: no faster than that, rad/s; `gain`: how eagerly the last bit is made up, 1/s. Tells how far it turns now. */
  step(left: number, dt: number, most: number, gain: number): number {
    const far = Math.abs(left);
    // Never so fast that it could not stop in time.
    const want = Math.sign(left) * Math.min(most, far * gain, Math.sqrt(1.4 * GATHERS * far));
    this.v += clamp(want - this.v, -GATHERS * dt, GATHERS * dt);
    return this.v * dt;
  }
  rest(): void {
    this.v = 0;
  }
}
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** On foot the lens comes so much later than the bean up and down, on something that rolls or floats later still, s. */
const FOOT = 0.17;
const RIDES = 0.24;
/** The faster both go up or down, the closer the lens stays: at so many m/s twice as close. It must not chase a bean that stands already. */
const HASTE = 5;
/** A bean in the air may rise and fall so far in the picture before the lens goes with it, as shares of how far away the lens is, and at most, m. */
const RISE = 0.3;
const SINK = 0.12;
const MOST = 1.3;
/** Further off than that nothing is softened, m. */
const LOST = 6;

/** Under an open lantern the way may be long: the lens catches up with the bean in about this time, s. */
const CATCHES = 1.4;

/** Whether a bean hops or falls, or glides: nothing carries it, and mostly it comes down again soon. */
export function hops(m: Mirror): 'hop' | 'glide' | null {
  const p = m.players.get(m.you);
  if (!p || p.grounded || p.swim || p.seated || p.dive || p.rides || p.flies || p.rope || p.held) return null;
  return p.glide ? 'glide' : 'hop';
}
type Air = ReturnType<typeof hops>;

/**
 * The same for the moment that is shown. Together, news of the feet is here a tenth of a second before the picture of them, and between two
 * pieces of news the bean is on its way: it is in the air from the last time it was seen on the ground until it is seen there again.
 */
export class Feet {
  private readonly l: { at: number; air: Air }[] = [];
  private seen = 0;
  now(m: Mirror): Air {
    const { l } = this;
    if (m.time < this.seen) l.length = 0;
    const air = hops(m);
    const last = l[l.length - 1]?.air;
    if (air !== last) l.push({ at: air && !last ? this.seen : m.time, air });
    this.seen = m.time;
    while (l.length > 1 && l[1].at <= m.shown) l.shift();
    return l[0].air;
  }
}

/** How high the lens looks from: steps, bumps and hops of the bean arrive there softly or not at all. */
export class Height {
  private readonly spring = new Spring(0);
  private stands = NaN;
  private was = 0;
  /** `y`: where the bean is now; `far`: how far away the lens is, 0 in its eyes; `air`: it is off the ground; `rides`: something carries it. */
  step(y: number, far: number, air: Air, rides: boolean, dt: number): number {
    const { spring } = this;
    const goes = Math.abs(y - this.was) / Math.max(dt, 0.004);
    this.was = y;
    if (!(Math.abs(y - spring.at) < LOST) || Number.isNaN(this.stands)) {
      this.stands = y;
      spring.put(y);
      return y;
    }
    if (air === 'glide') this.stands += (y - this.stands) * (1 - Math.exp(-dt / CATCHES));
    // Through the eyes a hop is a hop: whoever looks along a wall wants to see over it.
    this.stands = air ? clamp(this.stands, y - Math.min(MOST, far * RISE), y + Math.min(MOST, far * SINK)) : y;
    return spring.to(this.stands, (rides ? RIDES : FOOT) / (1 + Math.min(goes, Math.abs(spring.v)) / HASTE), dt);
  }
}
