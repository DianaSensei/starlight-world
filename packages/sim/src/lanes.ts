import { v3, type Vec } from './math';

export type LaneId = 'village' | 'forge' | 'frost';
/** A way over open water from the quay of the market to another island, clear of its rocks and shallows. */
export interface Lane {
  id: LaneId;
  /** Where it leads, and the paint of its lanterns. */
  name: string;
  paint: number;
  /** The middle of it, from the quay outwards. */
  road: readonly Vec[];
}
const way = (...at: readonly (readonly [number, number])[]): Vec[] => at.map(([x, z]) => v3(x, 0, z));
export const LANES: readonly Lane[] = [
  { id: 'village', name: 'Làng Chài', paint: 3, road: way([66, 50], [88, 67], [98, 71], [104, 71]) },
  { id: 'forge', name: 'Đảo Lửa', paint: 1, road: way([66, 48], [75, 30], [79, 0], [81, -30], [82, -45], [92, -53]) },
  // There is no quay on that side of the ice: a sandy cove is where boats run aground softly.
  { id: 'frost', name: 'Đảo Băng', paint: 2, road: way([66, 48], [75, 30], [79, 0], [81, -30], [78, -54], [68, -78], [48, -100], [20, -120], [-20, -134], [-52, -141], [-74, -146], [-81, -135.5]) },
];
export const laneOf = (id: LaneId): Lane => LANES.find((l) => l.id === id)!;

/** Where on a road somebody is: how far beside it, and how far along it from its start, m. */
function along(road: readonly Vec[], p: { x: number; z: number }): { off: number; at: number; long: number } {
  let [off, at, long] = [Infinity, 0, 0];
  for (let i = 0; i + 1 < road.length; i++) {
    const [a, b] = [road[i], road[i + 1]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const l = Math.hypot(dx, dz);
    const u = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (l * l)));
    const d = Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u);
    if (d < off) [off, at] = [d, long + l * u];
    long += l;
  }
  return { off, at, long };
}
/** How far it is by boat to the end of a lane, or back to the quay they all start from, along the lanterns, m. */
export function seaway(p: { x: number; z: number }, to: LaneId | 'quay'): number {
  const here = LANES.map((l) => ({ id: l.id, ...along(l.road, p) })).sort((a, b) => a.off - b.off);
  const near = here[0];
  if (to === 'quay') return near.off + near.at;
  const own = here.find((l) => l.id === to)!;
  // From another lane it goes back to where the two part: that is where the way to it is shortest.
  const over = own.off + own.long - own.at;
  return near.id === to || own.off < SHARED ? over : Math.min(over, near.off + near.at + own.long);
}

/** A basket with a paper lantern on a cane, moored beside the way: how far apart they are, and how far beside its middle, m. */
const EVERY = 24;
const BESIDE = 4;
/** Lanes that run together share their buoys from so near on, m. */
const SHARED = 7;
export interface Buoy {
  x: number;
  z: number;
  /** Lanes it stands on, in the order of `LANES`. */
  to: LaneId[];
  /** How many come before it on the way out. */
  no: number;
  /** Way out of the lane there. */
  yaw: number;
}
function moor(): Buoy[] {
  const out: Buoy[] = [];
  for (const { id, road } of LANES) {
    let [left, no] = [EVERY * 0.35, 0];
    for (let i = 0; i + 1 < road.length; i++) {
      const [a, b] = [road[i], road[i + 1]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const long = Math.hypot(dx, dz);
      for (; left <= long; left += EVERY) {
        const u = left / long;
        // To the right of whoever goes out.
        const at = { x: a.x + dx * u - (dz / long) * BESIDE, z: a.z + dz * u + (dx / long) * BESIDE };
        const there = out.find((o) => Math.hypot(o.x - at.x, o.z - at.z) < SHARED);
        if (there) there.to.push(id);
        else out.push({ ...at, to: [id], no, yaw: Math.atan2(dx, dz) });
        no++;
      }
      left -= long;
    }
  }
  return out;
}
export const BUOYS: readonly Buoy[] = moor();
