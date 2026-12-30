import { clamp, v3, type Vec } from '@starlight/sim';

/** How fast a jump of the guess is made up for, 1/s: quickly beside a wall. */
const MENDS = 14;
const NUDGES = 20;
/** The guess may go so much faster than the legs before that counts as a jump, m/s. */
const SPARE = 1.5;
/** Its speed upwards may change by so much from one picture to the next, m/s. */
const HEAVE = 2.5;

/**
 * A guess about what comes jumps when it turns out wrong: something stands in the way after all, or the floor ends. The picture never does: it goes
 * on as fast as before, and the difference fades like a door with a damper on it.
 */
export class Soften {
  private goal: Vec | null = null;
  private readonly off = v3();
  private readonly pull = v3();
  /** Where the guess went from the picture before to the last one, m. */
  private went = v3();
  /** Speed upwards of the last picture, m/s. */
  rises = 0;

  forget(): void {
    this.goal = null;
    this.rises = 0;
    this.went = v3();
    Object.assign(this.off, v3());
    Object.assign(this.pull, v3());
  }
  /** `to`: the guess. `carried`: so far the floor has brought it since the last picture. `by`: what the legs did, m/s. `leaps`: the speed upwards it has just begun a hop or a fall with, or come down with. */
  step(to: Vec, carried: Vec, by: Vec, stops: boolean, dt: number, leaps?: number): Vec {
    const { goal, off, pull } = this;
    if (goal) {
      const d = v3(to.x - goal.x - carried.x, to.y - goal.y - carried.y, to.z - goal.z - carried.z);
      if (stops) {
        // Along a wall it is no matter how the legs would have gone, only how fast. But one that goes back all of a sudden has been pushed, by a cart
        // that came the other way, or has thought better of the side it slides off to: that is a jump.
        const { went } = this;
        const back = Math.min(0, d.x * went.x + d.z * went.z) / Math.max(1e-9, went.x * went.x + went.z * went.z);
        this.went = v3(d.x, 0, d.z);
        off.x -= back * went.x;
        off.z -= back * went.z;
        d.x -= back * went.x;
        d.z -= back * went.z;
        const long = Math.hypot(d.x, d.z);
        const over = Math.max(0, 1 - ((Math.hypot(by.x, by.z) + SPARE) * dt) / Math.max(1e-6, long));
        off.x -= d.x * over;
        off.z -= d.z * over;
      } else {
        this.went = v3(by.x * dt, 0, by.z * dt);
        off.x -= d.x - by.x * dt;
        off.z -= d.z - by.z * dt;
      }
      const v = d.y / dt;
      this.rises = clamp(v, (leaps ?? this.rises) - HEAVE, (leaps ?? this.rises) + HEAVE);
      off.y -= (v - this.rises) * dt;
    }
    this.goal = { ...to };
    // Too far off to be a mistake: it was put somewhere else.
    if (Math.hypot(off.x, off.y, off.z) > 8) for (const o of [off, pull]) Object.assign(o, v3());
    const w = stops ? NUDGES : MENDS;
    const e = Math.exp(-w * dt);
    for (const k of ['x', 'y', 'z'] as const) {
      const c = pull[k] + w * off[k];
      off[k] = (off[k] + c * dt) * e;
      pull[k] = (pull[k] - w * c * dt) * e;
    }
    return v3(to.x + off.x, to.y + off.y, to.z + off.z);
  }
}
