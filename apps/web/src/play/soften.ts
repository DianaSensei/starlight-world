import { clamp, LEGS, scale, v3, type Vec } from '@starlight/sim';

/** How fast a jump of the guess is made up for, 1/s: quickly beside a wall. */
const MENDS = 14;
const NUDGES = 20;
/** The guess may go so much faster than the legs before that counts as a jump, m/s. */
const SPARE = 1.5;
/** Its speed upwards may change by so much from one picture to the next, m/s. */
const HEAVE = 2.5;

/** What of a way lies outside of a circle. */
function past(d: Vec, x: number, z: number, r: number): [x: number, z: number] {
  const k = Math.max(0, 1 - r / Math.max(1e-6, Math.hypot(d.x - x, d.z - z)));
  return [(d.x - x) * k, (d.z - z) * k];
}

/**
 * A guess about what comes jumps when it turns out wrong: something stands in the way after all, or the floor ends. The picture never does: it goes
 * on as fast as before, and the difference fades like a door with a damper on it.
 */
export class Soften {
  private goal: Vec | null = null;
  private readonly off = v3();
  private readonly pull = v3();
  /** How fast the guess went from the picture before to the last one, m/s: pictures do not all take as long. */
  went = v3();
  /** Speed upwards of the last picture, m/s. */
  rises = 0;

  /** `goes`, `rises`: how fast it goes already, over the ground and upwards, m/s. */
  forget(goes: Vec = v3(), rises = 0): void {
    this.goal = null;
    this.rises = rises;
    this.went = { ...goes };
    Object.assign(this.off, v3());
    Object.assign(this.pull, v3());
  }
  /** `to`: the guess. `carried`: so far the floor has brought it since the last picture. `by`: what the legs did, m/s. `leaps`: the speed upwards it has just begun a hop or a fall with, or come down with. */
  step(to: Vec, carried: Vec, by: Vec, stops: boolean, dt: number, leaps?: number, goes?: Vec): Vec {
    const { goal, off, pull } = this;
    if (goal) {
      const d = v3(to.x - goal.x - carried.x, to.y - goal.y - carried.y, to.z - goal.z - carried.z);
      if (goes) {
        // It is known how fast it goes there, bumps and all: whatever else the guess does is a second thought. Only in the picture of the bump itself it
        // goes on up to there: that is a part of what it did before.
        const [x, z] = [this.went.x - goes.x, this.went.z - goes.z];
        const k = clamp(((d.x / dt - goes.x) * x + (d.z / dt - goes.z) * z) / Math.max(1e-9, x * x + z * z), 0, 1);
        const next = v3(goes.x + x * k, 0, goes.z + z * k);
        // A bump takes no time: whichever way that runs, what it leaves of a speed lies in the circle that has the whole speed for its diameter. But
        // to get up to a pace takes some, and so does another way round, even if the guess has just found out about it.
        const { went } = this;
        const [dx, dz] = [next.x - went.x, next.z - went.z];
        const bumps = Math.hypot(next.x - went.x / 2, next.z - went.z / 2) < Math.hypot(went.x, went.z) / 2 + 0.1;
        const l = bumps ? 1 : Math.min(1, (LEGS.grips * 1.2 * dt) / Math.max(1e-6, Math.hypot(dx, dz)));
        this.went = v3(went.x + dx * l, 0, went.z + dz * l);
        off.x -= d.x - this.went.x * dt;
        off.z -= d.z - this.went.z * dt;
      } else if (stops) {
        // Along a wall it is no matter how the legs would have gone, only how fast. But one that goes back all of a sudden has been pushed, by a cart
        // that came the other way, or has thought better of the side it slides off to: that is a jump.
        const went = scale(this.went, dt);
        const back = Math.min(0, d.x * went.x + d.z * went.z) / Math.max(1e-9, went.x * went.x + went.z * went.z);
        this.went = v3(d.x / dt, 0, d.z / dt);
        off.x -= back * went.x;
        off.z -= back * went.z;
        d.x -= back * went.x;
        d.z -= back * went.z;
        // Whichever way a wall runs, what it leaves of a way lies on the circle that has the whole way for its diameter. And whoever is pushed on and
        // on goes as it did a picture ago.
        const [mx, mz] = [(by.x * dt) / 2, (by.z * dt) / 2];
        const jumps = [past(d, mx, mz, Math.hypot(mx, mz) + SPARE * dt), past(d, went.x, went.z, SPARE * dt)];
        const [x, z] = Math.hypot(...jumps[0]) < Math.hypot(...jumps[1]) ? jumps[0] : jumps[1];
        off.x -= x;
        off.z -= z;
      } else {
        // Past the end of a wall the legs get up to their pace again, as they do in the town, and not from one picture to the next.
        const { went } = this;
        const most = Math.min(1, Math.hypot(by.x, by.z) / Math.max(1e-6, Math.hypot(went.x, went.z)));
        const [x, z] = [went.x * most, went.z * most];
        const k = Math.min(1, (LEGS.grips * dt) / Math.max(1e-6, Math.hypot(by.x - x, by.z - z)));
        this.went = v3(x + (by.x - x) * k, 0, z + (by.z - z) * k);
        off.x -= d.x - this.went.x * dt;
        off.z -= d.z - this.went.z * dt;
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
