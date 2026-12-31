import type RAPIER from '@dimforge/rapier3d-compat';
import type { Construct } from './construct';
import { add, dist, norm, scale, sub, v3, type Vec } from './math';
import type { World } from './world';

/** Shoves everything within `r` metres away, and tears the parts out that are closest. */
export function blast(w: World, at: Vec, r: number, power: number): void {
  w.emit({ t: 'boom', at, r });
  const shove = (b: RAPIER.RigidBody): void => {
    if (!b.isDynamic()) return;
    const c = b.worldCom();
    const d = dist(c, at);
    if (d > r) return;
    const k = 1 - d / r;
    b.applyImpulse(scale(add(norm(sub(c, at)), v3(0, 0.6, 0)), Math.min(power * k, b.mass() * 14)), true);
  };
  for (const p of w.players.values()) if (!p.seat) {
    p.jumpLock = 0.3;
    shove(p.body);
  }
  for (const id of w.items.keys()) shove(w.itemBody(id)!);
  const hits: [Construct, Set<number>][] = [];
  for (const m of w.machines.values()) {
    const out = new Set<number>();
    for (const p of m.con.parts) if (dist(m.posOf(p), at) < r * 0.36 && p.kind !== 'foundation' && p.kind !== 'iron') out.add(p.id);
    if (out.size) hits.push([m.con, out]);
    for (const b of m.bodies.values()) shove(b);
  }
  for (const [c, out] of hits) if (w.constructs.has(c.id)) w.sever(c, out);
}
