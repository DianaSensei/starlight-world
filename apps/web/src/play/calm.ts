import type { Mirror } from '@starlight/net';
import { add, addScaled, clamp, norm, sub, v3, type Vec } from '@starlight/sim';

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

/** A bean that gets so much faster or slower from one picture to the next, m/s, has not walked: it has taken a seat, or something has flung it. The lens comes after it in about this time, s, and learns such a speed in that. */
const LEAPS = 8;
const AFTER = 0.25;
const LEARNS = 0.3;
/** No machine that drives, sails or flies by itself gets faster or slower than that, m/s²: one that does has run into something, and the lens glides on until it has slowed down as softly. */
const BRAKES = 40;
/** Sideways the lens goes with the bean at once, for steering would feel late otherwise; but what takes the bean from one place to another in no time does not take the lens along. */
export class Follow {
  private readonly x = new Spring(0);
  private readonly z = new Spring(0);
  private was: Vec | null = null;
  private v = { x: 0, z: 0 };
  /** Where the lens looks, seen from the bean; `rides`: it sits in a machine. */
  step(at: Vec, dt: number, rides = false): { x: number; z: number } {
    const { was, v, x, z } = this;
    this.was = { ...at };
    if (!was) return { x: 0, z: 0 };
    const [dx, dz] = [at.x - was.x, at.z - was.z];
    // So far away the view is another one anyway.
    if (Math.hypot(dx, dz) > LOST) {
      this.v = { x: 0, z: 0 };
      x.put(0);
      z.put(0);
      return { x: 0, z: 0 };
    }
    const t = Math.max(dt, 0.004);
    const jolt = Math.hypot(dx / t - v.x, dz / t - v.z);
    const most = rides ? BRAKES * t : LEAPS;
    const k = jolt <= most ? 1 : rides ? most / jolt : 1 - Math.exp(-dt / LEARNS);
    if (jolt > most) {
      x.at -= dx - v.x * t;
      z.at -= dz - v.z * t;
    }
    v.x += (dx / t - v.x) * k;
    v.z += (dz / t - v.z) * k;
    return { x: x.to(0, AFTER, dt), z: z.to(0, AFTER, dt) };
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
/** After a bean that falls the lens gathers speed no faster than this, m/s²: it has let the bean go a good way already, and would have to make up for that all at once. */
const PULLS = 150;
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
    // The own bean that is shown ahead of the news has the feet of the moment.
    return m.players.get(m.you)?.feet === undefined ? l[0].air : air;
  }
}

/** The lens finds the middle of a swing in about this time, and goes over to it and back in that, s; the bean may swing so far out of the middle of the picture, as a share of how far away the lens is. That stands so much further off, m, and never nearer than so far, or the bean would swing out of the picture. */
const MIDDLE = 3;
const LETS = 0.7;
const OUT = 0.4;
const ROOM = 3;
const FULL = 7.6;
/** What is left of the swing comes to the lens softened over so long, s; not through the eyes, and hardly any more for a bean that has let go and falls. */
const SOFTENS = 0.17;
/** With a wall anywhere in its way over so much of the swing to either side, m, the lens goes with the bean instead, and for so long after, s: a bean that swings out of sight would pull it in with a leap, the longer the further off it is. */
const SWEEP = 4;
const WARY = 6;
/** Whether a bean swings on a rope: one that is tied at one end only, and bears it. `was`: it did a moment ago; at the top of a swing nothing pulls. */
export function swings(m: Mirror, was: boolean): boolean {
  const p = m.players.get(m.you);
  if (!p?.rope || p.grounded || p.swim || p.seated || p.held) return false;
  const r = m.ropes.get(p.rope);
  return !!r && !r.line && !(r.a && r.b) && (was || r.load > 0);
}
/** A bean on a loose rope swings metres to and fro and up and down, slowly: nothing makes sick more surely. It swings in the picture, and the lens stays in the middle of it all. */
export class Hang {
  private readonly share = new Spring(0);
  private middle: Vec | null = null;
  private look = v3();
  private way = v3(1, 0, 0);
  private on = false;
  private wary = 0;
  private room = ROOM;
  /** How much further off the lens stands, m. */
  get more(): number {
    return this.share.at * this.room;
  }
  /** `at`: the bean; `far`: how far away the lens is, 0 in its eyes; `back`: from the bean to where the lens wants to be; `free`: no wall stands between two places. Tells where the lens looks instead, seen from the bean. */
  step(at: Vec, m: Mirror, far: number, back: Vec, dt: number, free: (a: Vec, b: Vec) => boolean): Vec {
    this.on = swings(m, this.on);
    if (!this.on && this.share.at < 1e-3) this.middle = null;
    if (!this.on && !this.middle) return v3();
    if (!this.middle) this.look = { ...at };
    const mid = (this.middle ??= { ...at });
    for (const a of ['x', 'y', 'z'] as const) mid[a] += (at[a] - mid[a]) * (1 - Math.exp(-dt / MIDDLE));
    const off = sub(mid, at);
    const len = Math.hypot(off.x, off.y, off.z);
    const flat = Math.hypot(off.x, off.z);
    if (flat > 0.5) this.way = v3(off.x / flat, 0, off.z / flat);
    const most = far * OUT;
    const part = len > 1e-4 && most > 0 ? (most * Math.tanh(len / most)) / len : 0;
    this.room = Math.max(ROOM, FULL - Math.hypot(back.x, back.y, back.z));
    const lens = addScaled(add(mid, back), norm(back), this.room);
    const open = [-1, -0.5, 0, 0.5, 1].every((k) => free(addScaled(mid, this.way, k * SWEEP), lens)) && free(at, lens) && free(at, addScaled(at, off, part));
    this.wary = open ? this.wary - dt : WARY;
    const share = this.share.to(Number(this.on && this.wary <= 0), LETS, dt);
    const to = addScaled(at, off, part * share);
    const { look } = this;
    const soft = SOFTENS * share ** 3 * Math.min(1, far) + 1e-6;
    for (const a of ['x', 'y', 'z'] as const) look[a] += (to[a] - look[a]) * (1 - Math.exp(-dt / soft));
    return sub(look, at);
  }
}

/** How high the lens looks from: steps, bumps and hops of the bean arrive there softly or not at all. */
export class Height {
  private readonly spring = new Spring(0);
  private stands = NaN;
  private was = 0;
  /** `y`: where the bean is now; `far`: how far away the lens is, 0 in its eyes; `air`: it is off the ground; `rides`: something carries it. */
  step(y: number, far: number, air: Air, rides: boolean, dt: number, bean = y): number {
    const { spring } = this;
    const goes = Math.abs(bean - this.was) / Math.max(dt, 0.004);
    this.was = bean;
    if (!(Math.abs(y - spring.at) < LOST) || Number.isNaN(this.stands)) {
      this.stands = y;
      spring.put(y);
      return y;
    }
    if (air === 'glide') this.stands += (y - this.stands) * (1 - Math.exp(-dt / CATCHES));
    // Through the eyes a hop is a hop: whoever looks along a wall wants to see over it.
    this.stands = air ? clamp(this.stands, y - Math.min(MOST, far * RISE), y + Math.min(MOST, far * SINK)) : y;
    const { at, v } = spring;
    spring.to(this.stands, (rides ? RIDES : FOOT) / (1 + Math.min(goes, Math.abs(spring.v)) / HASTE), dt);
    const most = Math.abs(v) + PULLS * dt;
    if (Math.abs(spring.v) > most) {
      spring.v = Math.sign(spring.v) * most;
      spring.at = at + ((v + spring.v) / 2) * dt;
    }
    return spring.at;
  }
}

/** Where the ground stops a lens that falls after its bean, and where it lets it go on, the lens gets faster and slower no quicker than the first, and begins to slow down in time for the second, m/s². */
const SETS_OFF = 350;
const STOPS = 120;
/** Keeps a lens that goes down from doing so in jerks. */
export class Sink {
  private at = NaN;
  private v = 0;
  private goal = 0;
  /** At once, for a view that nothing softens. */
  put(goal: number): number {
    this.at = this.goal = goal;
    this.v = 0;
    return goal;
  }
  /** `goal`: how high it wants to be now; `floor`: it must not go further down than that. */
  step(goal: number, floor: number, dt: number): number {
    const t = Math.max(dt, 0.004);
    const way = goal - this.at;
    const goes = (goal - this.goal) / t;
    // Upwards there is something to be lifted over, and that does not wait.
    const there = this.at === this.goal;
    if (!(Math.abs(way) < LOST) || (way >= 0 && this.v >= 0 && there)) {
      this.put(goal);
      this.v = Math.abs(way) < LOST ? way / t : 0;
      return goal;
    }
    this.goal = goal;
    let v = way / t;
    // Too sudden: it goes along with the goal, and makes up for the rest so that it can still stop there.
    if (Math.abs(v - this.v) > SETS_OFF * t) v = goes + Math.sign(way) * Math.min(Math.abs(v), Math.sqrt(2 * STOPS * Math.abs(way)));
    const room = Math.max(0, this.at - floor);
    v = Math.max(v, -Math.min(room / t, Math.sqrt(2 * STOPS * room)));
    this.v = clamp(v, this.v - SETS_OFF * t, this.v + SETS_OFF * t);
    const to = Math.max(this.at + this.v * t, Math.min(goal, floor));
    // All but there is there.
    this.at = Math.abs(to - goal) < 1e-6 ? goal : to;
    return this.at;
  }
}
