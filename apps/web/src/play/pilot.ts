import type { ConView, Mirror } from '@starlight/net';
import { DIRS, rotate, v3, ZONES, type Terrain, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { pick } from './pick';

/** Where a flying machine would come down: its pilot sits on top of the view of that spot. */
export interface Below {
  from: Vec;
  foot: Vec;
  r: number;
  /** Goods to take are right under the clamp, or the ring they go to is right under the machine. */
  ok: boolean;
}
const DOWN = v3(0, -1, 0);

export function below(m: Mirror, terrain: Terrain, c: ConView): Below | null {
  if (c.anchored || !c.parts.some((p) => p.kind === 'gyro') || !c.parts.some((p) => p.kind === 'fan')) return null;
  const facing = (g: number, d: Vec): Vec => rotate(c.bodies.get(g)!.q, d);
  const clamp = c.parts.find((p) => p.kind === 'clamp' && facing(p.g, DIRS[p.dir]).y < -0.7);
  const lead = clamp ?? c.parts.find((p) => p.kind === 'seat');
  if (!lead) return null;
  const from = partPose(c, lead).p;
  const goods = [...m.items.entries()].filter(([, i]) => !i.boxed && Math.hypot(i.track.p.x - from.x, i.track.p.z - from.z) < 0.42 && i.track.p.y < from.y);
  // What hangs in the clamp already is not what lies below.
  const held = clamp && goods.find(([, i]) => from.y - i.track.p.y < 0.75);
  const hit = pick(m, terrain, [], from, DOWN, { max: 90, items: true, things: true, water: true, skipCon: c.id, skipItem: held?.[0] });
  if (!hit || hit.d < (held ? 0.9 : clamp ? 0.7 : 1.3)) return null;
  const foot = v3(from.x, hit.at.y + 0.04, from.z);
  const home = (): boolean => !!m.town?.orders.some((o) => {
    const z = ZONES[o.to];
    return z && Math.abs(foot.y - z.y) < 3 && Math.hypot(foot.x - z.x, foot.z - z.z) < z.r;
  });
  return { from, foot, r: clamp ? 0.42 : 0.9, ok: clamp && !held ? goods.length > 0 : home() };
}
