import type RAPIER from '@dimforge/rapier3d-compat';
import { cargoDef } from './cargo';
import { clamp, rotate, type Vec } from './math';
import type { World } from './world';

const SEA_KG = 1025;

/** Goods that keep water out are pushed up by the weight of the water they take the place of. */
export function stepAfloat(w: World, dt: number): void {
  for (const it of w.items.values()) {
    if (it.held || it.fixed) continue;
    const d = cargoDef(it.kind);
    const b = w.itemBody(it.id)!;
    const p = b.translation();
    if (p.y > d.r || w.terrain.at(p.x, p.z) > 0) continue;
    const under = clamp((d.r - p.y) / (2 * d.r), 0, 1);
    const v = b.linvel();
    const a = b.angvel();
    const drag = Math.max(0, 1 - 2.6 * under * dt);
    const room = d.shape === 'ball' || d.shape === 'cage' ? (4 / 3) * Math.PI * d.r ** 3 : d.shape === 'drum' ? 2 * Math.PI * d.r ** 3 : 8 * d.r ** 3;
    // An open or cracked thing fills up and sinks.
    const up = d.open || it.broken || it.soaked ? 0 : ((SEA_KG * room * under) / d.kg) * 9.81 * dt;
    b.setLinvel({ x: v.x * drag, y: v.y * drag + Math.min(up, 1.2), z: v.z * drag }, up > 0);
    b.setAngvel({ x: a.x * drag, y: a.y * drag, z: a.z * drag }, up > 0);
  }
}

/** Propellers push far below the weight of a boat. The outboard eases off before the bow stands up and the boat goes over. */
export function trim(b: RAPIER.RigidBody, dir: Vec, e: number): number {
  if (!e || Math.abs(dir.y) > 0.7) return e;
  const up = rotate(b.rotation(), { x: 0, y: 1, z: 0 });
  const w = b.angvel();
  const s = Math.sign(e);
  const rise = -(up.x * dir.x + up.z * dir.z) * s;
  const rate = -((w.y * up.z - w.z * up.y) * dir.x + (w.x * up.y - w.y * up.x) * dir.z) * s;
  return e * clamp(1 - (Math.abs(rise + 0.4 * rate) - 0.07) / 0.14, 0, 1);
}
