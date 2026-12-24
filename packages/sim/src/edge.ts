import type RAPIER from '@dimforge/rapier3d-compat';
import { GROUPS } from './machine';
import { clamp, dist, v3, type Vec } from './math';
import type { World } from './world';

/** A rope lies this far above what it rests on, metres, and is felt for at steps of so much. */
const LIES = 0.04;
const STEP = 0.12;

/** A rope begins to lift its load over an edge this far below it, metres. */
const NEAR = 1.4;
/** One thing after the other: what is further from the load than this does not matter to it yet, metres. */
const FAR = 1.4;
/** It leads so much higher than the load needs, or that would be dragged against the edge for the last bit, metres. */
const CLEAR = 0.3;
/** A rope is thrown over things that rise so much above both its ends, metres. */
const OVER = 0.6;
/** An edge is known to within this much, metres. */
const RIM = STEP + 0.03;

const skips = (own: readonly number[]) => (own.length ? (c: RAPIER.Collider): boolean => !own.includes(c.handle) : undefined);
/** Nothing that stands still is between two places. Ends rest on things themselves, so the last bit on either side does not count. */
function clear(w: World, p: Vec, q: Vec, own: readonly number[]): boolean {
  const { R, phys } = w;
  const l = dist(p, q);
  if (l < 0.01) return true;
  const skip = Math.min(0.15, l * 0.1);
  const way = v3((q.x - p.x) / l, (q.y - p.y) / l, (q.z - p.z) / l);
  const only = R.QueryFilterFlags.ONLY_FIXED | R.QueryFilterFlags.EXCLUDE_SENSORS;
  return !phys.castRay(new R.Ray(v3(p.x + way.x * skip, p.y + way.y * skip, p.z + way.z * skip), way), l - 2 * skip, true, only, GROUPS.look >>> 0, undefined, undefined, skips(own));
}
/** The last piece of such a way leads through a floor: the load has got under what the rope lies on. */
export function cuts(w: World, by: readonly Vec[], a: Vec, b: Vec, own: readonly number[]): boolean {
  const through = (p: Vec, end: Vec): boolean => {
    const l = Math.hypot(end.x - p.x, end.z - p.z) || 1;
    return end.y < p.y - 0.6 && !clear(w, v3(p.x + ((end.x - p.x) / l) * RIM, p.y, p.z + ((end.z - p.z) / l) * RIM), end, own);
  };
  return !!by.length && (through(by[0], a) || through(by[by.length - 1], b));
}

/**
 * The places where a rope that is pulled tight from one point to another bends: the shortest way over the ground, quays and decks in between.
 * `own`: blocks that do not count, by collider. `lowA` and `lowB`: how deep the load at that end reaches down. It is lifted, more and more on the way up to an edge, until all of it is over it.
 */
export function over(w: World, a: Vec, b: Vec, lowA = a.y, lowB = b.y, own: readonly number[] = []): Vec[] {
  const { R, phys } = w;
  const flat = Math.hypot(b.x - a.x, b.z - a.z);
  if (flat < 0.15 || dist(a, b) > 60) return [];
  const only = R.QueryFilterFlags.ONLY_FIXED | R.QueryFilterFlags.EXCLUDE_SENSORS;
  const counts = skips(own);
  const free = (p: Vec, q: Vec): boolean => clear(w, p, q, own);
  const down = (p: Vec, far: number): RAPIER.RayColliderHit | null => phys.castRay(new R.Ray(p, { x: 0, y: -1, z: 0 }), far, true, only, GROUPS.look >>> 0, undefined, undefined, counts);
  const [deepA, deepB] = [a.y - lowA, b.y - lowB];
  if (free(a, b) && (deepA < 0.1 || free(v3(a.x, lowA + 0.1, a.z), b)) && (deepB < 0.1 || free(a, v3(b.x, lowB + 0.1, b.z)))) return [];
  const n = Math.min(60, Math.ceil(flat / STEP));
  const top = Math.max(a.y, b.y) + 0.05;
  const low = Math.min(lowA, lowB);
  // Upper hull of the ground below, as [how far along, height].
  const hull: [number, number][] = [[0, a.y]];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    let y = b.y;
    if (i < n) {
      // Beside the seams of the ground, where a ray may slip through.
      const at = (y: number): Vec => v3(a.x + (b.x - a.x) * t + 0.013, y, a.z + (b.z - a.z) * t + 0.017);
      let from = top;
      let hit = down(at(from), from - low + 0.1);
      if (!hit) continue;
      // It is thrown over a thing that stands in its way. A block that it is tied to, or a wall much higher than both ends, has a gap for it.
      if (hit.timeOfImpact < 1e-3 && !down(a, 0.01) && !down(b, 0.01)) hit = down(at((from = top + OVER)), from - low + 0.1);
      if (!hit || hit.timeOfImpact < 1e-3) return [];
      const ground = from - hit.timeOfImpact;
      const lift = (end: Vec, low: number, deep: number, far: number): number => (ground > low + 0.1 ? (deep + CLEAR) * clamp((end.y - ground) / NEAR + 1, 0, 1) * clamp((FAR - far) / 0.5, 0, 1) : 0);
      y = ground + Math.max(LIES, lift(a, lowA, deepA, flat * t), lift(b, lowB, deepB, flat * (1 - t)));
    }
    while (hull.length > 1) {
      const [t0, y0] = hull[hull.length - 2];
      const [t1, y1] = hull[hull.length - 1];
      if ((y1 - y0) * (t - t0) > (y - y0) * (t1 - t0) + 1e-6) break;
      hull.pop();
    }
    hull.push([t, y]);
  }
  return hull.slice(1, -1).map(([t, y]) => v3(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t));
}
/** Length of the way from one place to another over the bends in between. */
export function wayLong(a: Vec, bends: readonly Vec[], b: Vec): number {
  let sum = 0;
  let from = a;
  for (const p of [...bends, b]) {
    sum += dist(from, p);
    from = p;
  }
  return sum;
}
