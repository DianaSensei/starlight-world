import type RAPIER from '@dimforge/rapier3d-compat';
import { cargoDef, sizeOf } from './cargo';
import { add, dot, len, scale, sub, v3, type Vec } from './math';
import type { World } from './world';

const G = 9.81;
/** A ball that rolls without slipping gains this much of what pulls it along: the rest goes into its spin. */
const ROLLS = 5 / 7;

/** What goods lie on: its body and the way up from its surface. */
function floorOf(w: World, id: number): { b: RAPIER.RigidBody | null; n: Vec } | null {
  const col = w.itemCollider(id)!;
  let on: { b: RAPIER.RigidBody | null; n: Vec } | null = null;
  w.phys.contactPairsWith(col, (o) =>
    w.phys.contactPair(col, o, (c) => {
      const n = c.normal();
      const up = n.y < 0 ? -1 : 1;
      if (c.numContacts() > 0 && n.y * up > (on?.n.y ?? 0.5)) on = { b: o.parent(), n: v3(n.x * up, n.y * up, n.z * up) };
    }),
  );
  return on;
}

/**
 * No melon is a perfect ball and no plank is perfectly hard, so a little of its weight always holds a round thing back.
 * It lies still on a deck that is nearly level, and comes to rest after a push instead of creeping on for ever.
 */
export function stepRoll(w: World, dt: number): void {
  for (const it of w.items.values()) {
    const { stiff } = cargoDef(it.kind);
    if (!stiff || it.held || it.fixed) continue;
    const b = w.itemBody(it.id)!;
    const on = b.isSleeping() ? null : floorOf(w, it.id);
    if (!on) continue;
    const { n } = on;
    // Everything counts against the floor, which may be a boat under way.
    const spin = on.b?.angvel() ?? v3();
    const v = b.linvel();
    const past = sub(v, on.b?.velocityAtPoint(b.translation()) ?? v3());
    const along = sub(past, scale(n, dot(past, n)));
    const pull = v3(G * n.y * n.x, G * (n.y * n.y - 1), G * n.y * n.z);
    const hold = stiff * G * n.y;
    const pace = len(along);
    const lies = pace <= hold * ROLLS * dt && len(pull) <= hold;
    const less = lies ? 1 : Math.min(1, (hold * ROLLS * dt) / pace);
    // What lies still is kept from what gravity gives it until the next step, or it would creep down the slope.
    const to = sub(v, add(scale(along, less), scale(pull, lies ? ROLLS * dt : 0)));
    const turn = sub(b.angvel(), spin);
    b.setLinvel(to, false);
    b.setAngvel(add(spin, scale(turn, 1 - less)), false);
    // The floor is what holds it, so the floor is pulled along: without that a melon would push a boat across the sea.
    if (on.b?.isDynamic()) on.b.applyImpulseAtPoint(scale(sub(v, to), b.mass()), sub(b.translation(), scale(n, sizeOf(it))), false);
  }
}
