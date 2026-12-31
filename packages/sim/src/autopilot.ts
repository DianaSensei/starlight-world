import { localRot, type Part } from './construct';
import { GROUPS, type Controls, type Machine } from './machine';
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
  /** Way down from LEVEL over the beacon to something that does not move, if there is any close to it. */
  floor(x: number, z: number): number | undefined;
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
/** Right over the goods, or near enough over a place to land, m, and how long it tries to get there before it comes down where it is, s. */
const OVER = 0.3;
const CLOSE = 0.6;
const PATIENCE = 30;
/** It has come down beside the goods and cannot get to them any more, a belt between its legs: up again for so long, s. */
const HOP = 1;
/** Goods so far from the beacon it comes down over, if its clamp is empty, m. */
const PICKS = 5.5;
/** Without goods to fetch it lands so far from the beacon, not on top of it, and further away only if there is nothing to stand on, m. */
const BESIDE = [1.8, 2.7, 3.6];
/** It looks all round the beacon, first where it comes from: by so many steps to either side, rad. */
const ROUND = Array.from({ length: 10 }, (_, i) => i * 0.35);
/** So far out are its legs, and so much higher or lower than the beacon may be what they stand on, m. */
const LEGS = 1.6;
const LEVEL = 1.3;
/** The edge of a quay goes down steeply: between the legs it must not be more than this, m. */
const EVEN = 0.7;
/** No higher over the beacon than this it is as good as down: then it does not wait for a better moment any more, m. */
const LOW = 2.6;

/** Steers a machine that nobody sits in to a beacon, and knows whether it has got there. */
export class Autopilot {
  /** It stands beside the beacon. */
  there = false;
  /** So long ago it began to come down, and so long it has been standing still since, s. */
  private landing = 0;
  private rest = 0;
  private hop = 0;
  /** Where it lands without goods, from the beacon. */
  private place?: Vec;

  /** It has no beacon to go to, or is told to wait. */
  idle(): void {
    this.there = false;
    this.landing = this.rest = this.hop = 0;
    this.place = undefined;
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
    this.hop -= dt;
    const down = this.hop < 0 && (this.landing > BRAKES || Math.hypot(v.x, v.z) < SLOW) ? 1 : 0;
    this.rest = down && Math.hypot(v.x, v.y, v.z) < STILL ? this.rest + dt : 0;
    const goods = s.goods();
    const { x, z } = (this.place ??= beside(s));
    // Where it stands it stays: the clamp closes, or opens, only a while later.
    const over = goods ?? (this.there ? v3() : v3(to.x + x, 0, to.z + z));
    const late = this.landing > PATIENCE;
    const near = Math.hypot(over.x, over.z) < (goods ? OVER : CLOSE);
    const low = s.at.y < s.goal.y + LOW;
    this.there ||= this.rest > RESTS && (late || (goods ? near && goods.y > -OVER : low));
    // It waits above until it is over that place, and stops again if the wind takes it off: a quay is not wide. Far below means go on down.
    if (late || !goods) over.y = near || late || low ? -99 : -1;
    if (goods && low && !near && !late && !this.there && this.rest > 2 * RESTS) this.hop = HOP;
    return { fwd: 0, turn: 0, act: this.hop > 0 ? 1 : 0, down, over };
  }
}

/** A place beside the beacon where all legs have something to stand on, as much on this side of it as can be. */
function beside({ at, goal, floor }: Leg): Vec {
  const from = Math.atan2(at.x - goal.x, at.z - goal.z);
  const spots = BESIDE.flatMap((r) => ROUND.flatMap((a) => [from + a, from - a]).map((a) => v3(Math.sin(a) * r, 0, Math.cos(a) * r)));
  const holds = ({ x, z }: Vec): boolean => {
    const down = [[0, 0], [LEGS, LEGS], [LEGS, -LEGS], [-LEGS, LEGS], [-LEGS, -LEGS]].map(([a, b]) => floor(goal.x + x + a, goal.z + z + b) ?? 99);
    return Math.max(...down) < 99 && Math.max(...down) - Math.min(...down) < EVEN;
  };
  // On a boat there is none to be seen: then this side will do.
  return spots.find(holds) ?? spots[0];
}

/** What it asks of its machine now; nothing without a beacon of its channel. */
export function guide(m: Machine, pilot: Autopilot, p: Part, dt: number): Controls | undefined {
  const { R, world } = m.env;
  const { x, z } = m.bodyOf(p).worldCom();
  // Its middle goes there, wherever on it the autopilot sits.
  const at = v3(x, m.posOf(p).y, z);
  const goal = m.env.beacon(p.cfg, at);
  return goal ? pilot.step({
    at, goal, v: m.bodyOf(p).linvel(), ahead: m.dirOf(p, rotate(localRot(p), v3(0, 0, 1))), flies: m.con.parts.some((q) => q.kind === 'gyro'),
    goods: () => m.env.below(m, PICKS, goal), surface: (x, y, z) => m.env.surface(x, y, z),
    floor: (x, z) => world.castRay(new R.Ray(v3(x, goal.y + LEVEL, z), v3(0, -1, 0)), 2 * LEVEL, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC, GROUPS.look >>> 0)?.timeOfImpact,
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
