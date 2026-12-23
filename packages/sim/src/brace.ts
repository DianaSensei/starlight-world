import type RAPIER from '@dimforge/rapier3d-compat';
import { addScaled, dot, len, scale, v3, type Vec } from './math';
import { PLAYER_STAND, type Player } from './players';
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
/** What hands pull presses back on the feet; in the air, on the bean itself. */
export function brace(w: World, p: Player, imp: Vec): void {
  if (p.floor !== null) pass(w, p, scale(imp, -1));
  else if (!p.grounded) p.body.applyImpulse(scale(imp, -1), true);
}
