import type RAPIER from '@dimforge/rapier3d-compat';
import { MAP, MAP_D, MAP_W, SKY } from './terrain';
import type { World } from './world';

/** The height map, the island in the sky, trees and rocks, as bodies that never move. */
export function layGround(w: World): RAPIER.Collider[] {
  const { R, phys, terrain: t } = w;
  const h = new Float32Array(t.w * t.d);
  for (let i = 0; i < t.w; i++) for (let j = 0; j < t.d; j++) h[i * t.d + j] = t.heights[j * t.w + i];
  const land = phys.createCollider(
    R.ColliderDesc.heightfield(t.d - 1, t.w - 1, h, { x: MAP_W, y: 1, z: MAP_D }, R.HeightFieldFlags.FIX_INTERNAL_EDGES)
      .setTranslation((MAP.x0 + MAP.x1) / 2, 0, (MAP.z0 + MAP.z1) / 2)
      .setFriction(0.9),
  );
  const sky = phys.createCollider(R.ColliderDesc.cylinder(3, SKY.r).setTranslation(SKY.x, SKY.h - 3, SKY.z).setFriction(0.9));
  for (const n of w.nodes) {
    const r = n.mat === 'bamboo' ? 0.35 : n.mat === 'wood' || n.mat === 'latex' ? 0.4 : 0.7;
    const tall = n.mat === 'bamboo' || n.mat === 'wood' || n.mat === 'latex';
    phys.createCollider((tall ? R.ColliderDesc.cylinder(1.6, r) : R.ColliderDesc.ball(r * n.s)).setTranslation(n.x, n.y + (tall ? 1.4 : 0.25), n.z).setFriction(0.6));
  }
  return [land, sky];
}
