import { airAt } from './air';
import type { Game } from './game';
import { v3, type Vec } from './math';
import type { Player } from './players';
import { hourAt, SKY } from './terrain';

/** What a bean is in the middle of: a flight under the lantern, or a ride. */
interface Trip {
  /** Where the lantern opened, and the lowest point since. */
  from?: Vec;
  low: number;
  /** Seconds in the air and at sea on the seat of a machine. */
  air: number;
  sea: number;
}
const trips = new WeakMap<Player, Trip>();

/** A rainbow stands 42 degrees around the point opposite the sun: with the sun higher than this none of it is above the horizon. */
const HIGH = 0.64;
/** Way to the sun over the ground and its height, as the sky draws it. */
export const sunSide = (hour: number, winter: number): { x: number; z: number; up: number } => {
  const a = ((hour - 5.6) / 12.85) * Math.PI;
  const x = Math.cos(a);
  const l = Math.hypot(x, 0.42);
  return { x: x / l, z: 0.42 / l, up: Math.atan2(Math.sin(a) * 0.95 * (1 - 0.34 * winter), l) };
};

/** Things worth seeing and doing out there that no order asks for. Runs four times a second. */
export function stepSights(g: Game, dt: number): void {
  const w = g.world;
  const hour = hourAt(w.time);
  const sun = hour > 6 && hour < 18.2 && w.sky.bow > 0.5 ? sunSide(hour, w.sky.season[3]) : undefined;
  if ((g.stats.toss ?? 0) >= 8) g.discover('toss');
  for (const p of w.players.values()) {
    const at = p.body.translation();
    const v = p.body.linvel();
    const over = Math.hypot(at.x - SKY.x, at.z - SKY.z) < SKY.r;
    let t = trips.get(p);
    if (!t) trips.set(p, (t = { low: 0, air: 0, sea: 0 }));
    if (over && p.grounded && at.y > SKY.h - 2) g.discover('isle');
    // A ball at that speed hops from bump to bump; whoever only falls has been in the air for longer.
    if (p.roll && p.air < 0.35 && Math.hypot(v.x, v.y, v.z) > 18.2) g.discover('speed');
    if (!p.glide) t.from = undefined;
    else {
      if (!t.from) [t.from, t.low] = [v3(at.x, at.y, at.z), at.y];
      t.low = Math.min(t.low, at.y);
      if (at.y - t.low > 10 && airAt(w, at).y > 2) g.discover('updraft');
      if (Math.hypot(at.x - t.from.x, at.z - t.from.z) > 120) g.discover('wide');
    }
    // With the sun behind, and the eyes not on the ground.
    const { yaw, pitch } = p.input;
    if (sun && sun.up < HIGH && at.y > 0 && pitch > -0.3 && Math.sin(yaw) * sun.x + Math.cos(yaw) * sun.z < -0.8) g.discover('bow');
    const m = p.seat && w.machines.get(p.seat.c);
    const fast = m && !m.anchored ? Math.hypot(v.x, v.y, v.z) : 0;
    const bed = w.terrain.at(at.x, at.z);
    t.air = fast > 1 && !over && at.y - Math.max(0, bed) > 10 ? t.air + dt : 0;
    t.sea = fast > 1.5 && at.y < 3 && bed < -1.5 ? t.sea + dt : 0;
    if (t.air > 2) g.discover('fly');
    if (t.sea > 4) g.discover('boat');
  }
}
