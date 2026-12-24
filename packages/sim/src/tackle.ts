import type RAPIER from '@dimforge/rapier3d-compat';
import { add, clamp, cross, dist, dot, sub, v3, type Vec } from './math';
import type { World } from './world';

/** A pulley that a rope runs through: the part, and how far along the rope it is, metres. */
export interface Via {
  c: number;
  id: number;
  s: number;
}
/** One rope runs through so many pulleys at most. */
export const VIAS = 8;

/** A winch: its power, W, the most it pulls, N, and how fast it takes up an empty rope or lets one go, m/s. */
const WATTS = 800;
export const WINCH_PULL = 1500;
const SPOOL = 1.5;
/** Rope that slips out of it for every time it is pulled so hard once more, m/s. */
const SLIPS = 0.8;
/** Share of the power a winch takes while it lets rope out against its brake. */
const LETS = 0.1;
export const reeling = (effort: number): number => (effort > 0 ? effort : -effort * LETS);

/** How fast the winch `id` of machine `c` takes up rope, m/s; below zero when it lets it out. Without power its brake holds. */
export function winds(w: World, c: number, id: number, pull: number): number {
  const m = w.machines.get(c);
  if (m?.byId.get(id)?.kind !== 'winch') return 0;
  const e = m.effort.get(id) ?? 0;
  if (!e || m.served < 0.05) return 0;
  if (e < 0) return SPOOL * e;
  // Its clutch slips before anything breaks.
  if (pull > WINCH_PULL) return SLIPS * (1 - pull / WINCH_PULL);
  // Slower the harder the rope pulls, down to nothing.
  return Math.min(SPOOL, (WATTS * m.served) / Math.max(pull, 1)) * e * clamp((WINCH_PULL - pull) / 150, 0, 1);
}

/** Rope starts and stops running gently, m/s²: what hangs on it must not fall faster than the rope comes. */
const EASE = 5;
export const ease = (now: number, want: number, dt: number): number => now + clamp(want - now, -EASE * dt, EASE * dt);

/** Goods are pulled up to a pulley no closer than this, m, and one block to another. */
const JAM = 0.45;
const BLOCKS = 0.64;
/** What hangs on the rope has come up to a pulley, or one pulley to the next: nothing pulls it any further. Takes the places that hold the rope, in order. */
export const meets = (list: readonly { p: Vec; con?: number }[], room = 0): boolean =>
  list.some((n, k) => {
    const o = list[k - 1];
    return k > 0 && (n.con === undefined || n.con !== o.con) && dist(n.p, o.p) < (n.con === undefined || o.con === undefined ? JAM : BLOCKS) + room;
  });

interface Spot {
  p: Vec;
  body?: RAPIER.RigidBody;
}
/** How easily places give way when each of them is pushed its own way at once, 1/kg. Places on one body move together. */
export function yields(spots: readonly Spot[], g: readonly Vec[]): number {
  const all = new Map<number, { b: RAPIER.RigidBody; way: Vec; turn: Vec }>();
  spots.forEach((n, k) => {
    const b = n.body;
    if (!b?.isDynamic()) return;
    const was = all.get(b.handle) ?? { b, way: v3(), turn: v3() };
    all.set(b.handle, { b, way: add(was.way, g[k]), turn: add(was.turn, cross(sub(n.p, b.worldCom()), g[k])) });
  });
  let sum = 0;
  for (const { b, way, turn } of all.values()) {
    // To be read at once: whatever is asked of a body next is written over it.
    const i = b.effectiveWorldInvInertia();
    const t = v3(i.m11 * turn.x + i.m12 * turn.y + i.m13 * turn.z, i.m12 * turn.x + i.m22 * turn.y + i.m23 * turn.z, i.m13 * turn.x + i.m23 * turn.y + i.m33 * turn.z);
    sum += b.invMass() * dot(way, way) + dot(turn, t);
  }
  return sum;
}
