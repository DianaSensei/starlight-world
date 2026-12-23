import { qAxis, v3, type Quat, type Vec } from '@starlight/sim';

const X = v3(1, 0, 0);

/** Rotation that takes +Y to a unit direction. */
export function aim(d: Vec): Quat {
  const c = d.y;
  if (c < -0.9999) return qAxis(X, Math.PI);
  const w = Math.sqrt((1 + c) * 2);
  // cross(Y, d) / w
  return { x: d.z / w, y: 0, z: -d.x / w, w: w / 2 };
}
