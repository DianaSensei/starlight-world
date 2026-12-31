import { localRot, type Part } from './construct';
import type { Controls, Machine } from './machine';
import { clamp, norm, rotate, sub, v3, type Vec } from './math';

export interface Leg {
  at: Vec;
  goal: Vec;
  /** Where the machine points, and how fast it goes. */
  ahead: Vec;
  v: Vec;
  flies: boolean;
  /** Way from its empty clamp to the goods it could fetch here. */
  goods(): Vec | undefined;
  /** Height of the ground or the water under a place, looked for from a height. */
  surface(x: number, y: number, z: number): number;
}
/** Close enough to stop and come down, m. */
const NEAR = 2.2;
/** Coming down it may be this far off: over goods beside the beacon, or rocking on uneven ground. */
const GONE = 5;
/** Slow enough to come down, m/s, and how long it tries to get so slow, s. Whoever comes down while still braking drifts away again. */
const SLOW = 0.35;
const BRAKES = 5;
/** Coming down it moves faster than this, m/s. If it does not for so long, s, it stands on something, be it the ground, a deck or a boat that rocks. */
const STILL = 0.6;
const RESTS = 1;
/** Right over the goods, m, and how long it tries to get there, s. */
const OVER = 0.3;
const PATIENCE = 12;
/** Goods so far to the side it comes down over, if its clamp is empty: a place to land beside them is enough, m. */
const PICKS = 5.5;
/** Without goods to fetch it lands no further from the beacon than this, but not on top of it, m. */
const BESIDE = 1.8;

/** Steers a machine that nobody sits in to a beacon, and knows whether it has got there. */
export class Autopilot {
  /** It stands beside the beacon. */
  there = false;
  /** So long ago it began to come down, and so long it has been standing still since, s. */
  private landing = 0;
  private rest = 0;

  /** It has no beacon to go to, or is told to wait. */
  idle(): void {
    this.there = false;
    this.landing = this.rest = 0;
  }

  step(s: Leg, dt: number): Controls {
    const to = sub(s.goal, s.at);
    const flat = Math.hypot(to.x, to.z);
    if (flat < (this.landing ? GONE : NEAR)) return this.land(s, to, flat, dt);
    this.idle();
    return cruise(s, to, flat);
  }

  private land(s: Leg, to: Vec, flat: number, dt: number): Controls {
    const { v } = s;
    this.landing += dt;
    if (!s.flies) {
      this.there = true;
      return { fwd: 0, turn: 0, act: 0, down: 0 };
    }
    const down = this.landing > BRAKES || Math.hypot(v.x, v.z) < SLOW ? 1 : 0;
    this.rest = down && Math.hypot(v.x, v.y, v.z) < STILL ? this.rest + dt : 0;
    const goods = this.there ? undefined : s.goods();
    const right = !goods || (Math.hypot(goods.x, goods.z) < OVER && goods.y > -OVER) || this.landing > PATIENCE;
    this.there ||= right && this.rest > RESTS;
    const off = 1 - BESIDE / flat;
    // Far below: it does not wait until it is right over that place.
    const over = goods ?? (off > 0 ? v3(to.x * off, -99, to.z * off) : undefined);
    return { fwd: 0, turn: 0, act: 0, down, over };
  }
}

/** What it asks of its machine now; nothing without a beacon of its channel. */
export function guide(m: Machine, pilot: Autopilot, p: Part, dt: number): Controls | undefined {
  const at = m.posOf(p);
  const goal = m.env.beacon(p.cfg, at);
  return goal ? pilot.step({
    at, goal, v: m.bodyOf(p).linvel(), ahead: m.dirOf(p, rotate(localRot(p), v3(0, 0, 1))), flies: m.con.parts.some((q) => q.kind === 'gyro'),
    goods: () => m.env.below(m, PICKS, goal), surface: (x, y, z) => m.env.surface(x, y, z),
  }, dt) : undefined;
}

/** On the way: high enough over whatever lies ahead, slower when it gets near. */
function cruise(s: Leg, to: Vec, flat: number): Controls {
  const { at, goal, v } = s;
  // Positive angle: the goal is to the right.
  const angle = Math.atan2(s.ahead.z * to.x - s.ahead.x * to.z, s.ahead.x * to.x + s.ahead.z * to.z) * -1;
  const speed = Math.hypot(v.x, v.z);
  const slow = flat < 12 ? clamp(flat / 12 - speed / 14, -0.5, 1) : 1;
  let act = 0;
  let down = 0;
  if (s.flies) {
    let floor = -1e9;
    const d = norm(v3(to.x, 0, to.z));
    for (const k of [0, 6, 14, 24]) if (k <= flat + 4) floor = Math.max(floor, s.surface(at.x + d.x * k, 200, at.z + d.z * k));
    const want = Math.max(floor + 7, goal.y + 4);
    act = at.y < want - 1 ? 1 : 0;
    down = at.y > want + 3 ? 1 : 0;
    if (at.y < want - 5) return { fwd: 0, turn: clamp(angle * 1.4, -1, 1), act, down };
  }
  return { fwd: Math.abs(angle) > 1 ? 0 : slow * Math.cos(angle), turn: clamp(angle * 1.6, -1, 1), act, down };
}
