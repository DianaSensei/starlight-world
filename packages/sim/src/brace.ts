import type RAPIER from '@dimforge/rapier3d-compat';
import { addScaled, dot, len, scale, v3, type Vec } from './math';
import { PLAYER_KG, PLAYER_STAND, type Player } from './players';
import type { World } from './world';

/** The thing that moves under the feet of a bean, if any. */
export const underfoot = (w: World, p: Player): RAPIER.RigidBody | undefined => (p.floor === null ? undefined : (w.phys.getRigidBody(p.floor) ?? undefined));

/** What pulls on a standing bean pulls on whatever floats or rolls under its feet: nobody flies on their own strength. */
export function pass(w: World, p: Player, imp: Vec): void {
  const at = p.body.translation();
  underfoot(w, p)?.applyImpulseAtPoint(imp, v3(at.x, at.y - PLAYER_STAND, at.z), true);
}
/** What feet do in one step, m/s: they hold against the jerk of a rope first and walk with the grip that is left. `step` is the most they can do, `way` the change they want. */
export function footing(way: Vec, yank: Vec | undefined, step: number): Vec {
  const jerk = yank ? v3(yank.x, 0, yank.z) : v3();
  const hold = scale(jerk, -Math.min(1, step / Math.max(1e-6, len(jerk))));
  const l2 = dot(way, way);
  if (l2 < 1e-9) return hold;
  const h = dot(hold, way);
  const t = (Math.sqrt(Math.max(0, h * h + l2 * (step * step - dot(hold, hold)))) - h) / l2;
  return addScaled(hold, way, Math.min(1, t));
}
/** So much speed has to be lost in one step before anybody looks what took it, m/s. */
const TAKEN = 0.02;
/** What is flatter than this carries a bean and does not stop it; the edge of a low box is met from above. */
const FLOOR = 0.8;
/** Something of a machine, or what stands on it or leans against it: goods, a cart, a friend. */
function belongs(w: World, o: RAPIER.Collider, con: number): boolean {
  const own = w.ownerAt(o.handle);
  if (own === con) return true;
  const all = own === undefined ? [o.handle] : [...(w.machines.get(own)?.partOf.keys() ?? [])];
  return all.some((h) => {
    const c = w.phys.getCollider(h);
    let on = false;
    if (c) w.phys.contactPairsWith(c, (x) => void (on ||= w.ownerAt(x.handle) === con));
    return on;
  });
}
/**
 * Whoever pushes something on the boat they stand on pushes the deck back with their feet as hard: together that is nothing, or a raft
 * would run off with a bean that leans on its cabin. `imp` is what the bean gives, N·s, `con` what it stands on.
 */
export function shove(w: World, p: Player, o: RAPIER.Collider, imp: Vec, con: number | undefined): void {
  if (con !== undefined && belongs(w, o, con)) pass(w, p, scale(imp, -1));
}
/** The same for whatever stopped a bean: `went` is the speed it had set out with, `v` what is left of it. */
export function lean(w: World, p: Player, went: Vec, v: Vec, con: number): void {
  const lost = v3(v.x - went.x, 0, v.z - went.z);
  if (len(lost) < TAKEN) return;
  let own = false;
  w.phys.contactPairsWith(p.collider, (o) => {
    if (!own && belongs(w, o, con)) w.phys.contactPair(p.collider, o, (m) => (own ||= m.numContacts() > 0 && Math.abs(m.normal().y) < FLOOR));
  });
  if (own) pass(w, p, scale(lost, PLAYER_KG));
}
/** What hands pull presses back on the feet; in the air, on the bean itself. */
export function brace(w: World, p: Player, imp: Vec): void {
  if (p.floor !== null) pass(w, p, scale(imp, -1));
  else if (!p.grounded) p.body.applyImpulse(scale(imp, -1), true);
}
