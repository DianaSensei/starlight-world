import type RAPIER from '@dimforge/rapier3d-compat';
import { lerp, smoothstep } from './math';
import type { World } from './world';

/** The frozen pond behind the snow houses. `h`: height of the ice. */
export const POND = { x: -92, z: -114, r: 8.6, h: 3.9 } as const;
/** Thickness of what lies on the ground there, m: nobody notices the step. */
const SKIN = 0.015;

/** How far a point is from the shore of the pond, m; below 0 on the ice. The same line as `offPond` in gfx/pond.ts. */
export function offPond(x: number, z: number): number {
  const [dx, dz] = [x - POND.x, z - POND.z];
  const a = Math.atan2(dz, dx);
  return Math.hypot(dx, dz) - POND.r * (1 + 0.13 * Math.sin(2 * a + 0.6) + 0.06 * Math.sin(3 * a + 2.1));
}
export const onIce = (x: number, z: number): boolean => Math.abs(x - POND.x) < 13 && Math.abs(z - POND.z) < 13 && offPond(x, z) < 0;

/** Level ice in a low bank of snow. */
export function pondHeight(h: number, x: number, z: number): number {
  if (Math.abs(x - POND.x) > 18 || Math.abs(z - POND.z) > 18) return h;
  const d = offPond(x, z);
  return lerp(h, POND.h + 0.34 * smoothstep(0, 1.7, d), smoothstep(5.5, 1.7, d));
}

/** What slides here slides on: next to no hold for boxes, wheels and beans, whatever they are made of. */
export function layIce(w: World): RAPIER.Collider {
  const { R, phys } = w;
  return phys.createCollider(
    R.ColliderDesc.cylinder(0.05, POND.r * 1.19)
      .setTranslation(POND.x, POND.h + SKIN - 0.05, POND.z)
      .setFriction(0.045)
      .setFrictionCombineRule(R.CoefficientCombineRule.Min),
  );
}
