import type { Controls } from './machine';
import { clamp, norm, sub, v3, type Vec } from './math';

export interface Leg {
  at: Vec;
  goal: Vec;
  /** Where the machine points, and how fast it goes. */
  ahead: Vec;
  v: Vec;
  flies: boolean;
  /** It has said that it is there. */
  there: boolean;
  /** Height of what is under a place, looked for from a height. */
  surface(x: number, y: number, z: number): number;
}
/** Close enough to say so, m: off the beacon and, for what flies, above the ground. */
const NEAR = { flat: 2.2, high: 3.2 };
/** Once there it stays there until it is this far off, so that a machine rocking on its landing place says it once. */
const GONE = { flat: 3.8, high: 5 };

/** Steers a machine that nobody sits in to a beacon, and tells whether it has got there. */
export function steer(s: Leg): Controls & { there: boolean } {
  const { at, goal, flies, v } = s;
  const to = sub(goal, at);
  const flat = Math.hypot(to.x, to.z);
  const edge = s.there ? GONE : NEAR;
  if (flat < edge.flat) {
    const there = !flies || at.y - s.surface(at.x, at.y, at.z) < edge.high;
    if (there || flat < NEAR.flat) return { fwd: 0, turn: 0, act: 0, down: there || !flies ? 0 : 1, there };
  }
  // Positive angle: the goal is to the right.
  const angle = Math.atan2(s.ahead.z * to.x - s.ahead.x * to.z, s.ahead.x * to.x + s.ahead.z * to.z) * -1;
  const speed = Math.hypot(v.x, v.z);
  const slow = flat < 12 ? clamp(flat / 12 - speed / 14, -0.5, 1) : 1;
  const turn = clamp(angle * 1.6, -1, 1);
  let act = 0;
  let down = 0;
  if (flies) {
    let floor = -1e9;
    const d = norm(v3(to.x, 0, to.z));
    for (const k of [0, 6, 14, 24]) if (k <= flat + 4) floor = Math.max(floor, s.surface(at.x + d.x * k, 200, at.z + d.z * k));
    const want = Math.max(floor + 7, goal.y + 4);
    act = at.y < want - 1 ? 1 : 0;
    down = at.y > want + 3 ? 1 : 0;
    if (at.y < want - 5) return { fwd: 0, turn: clamp(angle * 1.4, -1, 1), act, down, there: false };
  }
  return { fwd: Math.abs(angle) > 1 ? 0 : slow * Math.cos(angle), turn, act, down, there: false };
}
