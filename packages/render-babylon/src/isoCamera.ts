/**
 * The game's isometric camera as pure maths (no Babylon import), taken from `Scene3D.render` in packages/runtime
 * so the Babylon stage frames the world exactly like the Pixi one: orthographic, 30 degrees up, orbiting the target
 * by `turn` (the 2D side turns its tiles by the same angle).
 */

/** CSS px per world unit at zoom 1 along a tile edge (the 2D renderer's tile width is 2 * PX). */
export const PX = 32 * Math.SQRT2;
/** Elevation of the camera above the ground plane, radians. */
export const ISO_ELEVATION = Math.PI / 6;
/** Distance of the camera from its target, world units (far enough that nothing near the target clips). */
export const ISO_DISTANCE = 140;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface IsoPose {
  position: Vec3;
  target: Vec3;
}

/**
 * Where the camera stands and what it looks at, for a target on the ground at tile (tx, ty) with ground height `eh`,
 * the view turned by `turn` radians. World x is the tile column, world z the tile row, y is up.
 */
export function isoPose(tx: number, ty: number, eh: number, turn: number): IsoPose {
  const k = (Math.cos(ISO_ELEVATION) / Math.SQRT2) * ISO_DISTANCE;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return {
    position: { x: tx + k * c + k * s, y: Math.sin(ISO_ELEVATION) * ISO_DISTANCE + eh, z: ty - k * s + k * c },
    target: { x: tx, y: eh, z: ty },
  };
}

/** Half the visible width in world units (the Pixi camera's `orthographicSize`). */
export function isoHalfWidth(cssWidth: number, zoom: number): number {
  return cssWidth / 2 / PX / zoom;
}

/** Orthographic frustum edges for a canvas of the given aspect (width / height): width is the fixed side. */
export function isoFrustum(halfWidth: number, aspect: number): { left: number; right: number; top: number; bottom: number } {
  const halfHeight = halfWidth / aspect;
  return { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight };
}
