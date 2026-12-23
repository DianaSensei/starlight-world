import { cargoDef } from './cargo';
import { clamp } from './math';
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
    const room = d.shape === 'ball' ? (4 / 3) * Math.PI * d.r ** 3 : d.shape === 'drum' ? 2 * Math.PI * d.r ** 3 : 8 * d.r ** 3;
    // An open or cracked thing fills up and sinks.
    const up = d.open || it.broken || it.soaked ? 0 : ((SEA_KG * room * under) / d.kg) * 9.81 * dt;
    b.setLinvel({ x: v.x * drag, y: v.y * drag + Math.min(up, 1.2), z: v.z * drag }, up > 0);
    b.setAngvel({ x: a.x * drag, y: a.y * drag, z: a.z * drag }, up > 0);
  }
}
