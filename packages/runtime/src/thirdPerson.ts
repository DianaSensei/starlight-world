/**
 * Third-person camera helpers (pure maths, no rendering): which way the 3D camera must turn to look along a tile
 * direction, how an angle eases the short way round, and which monster Tab locks onto.
 *
 * Conventions match `PerspectiveProjection`: the camera looks along the tile vector `(-cos yaw, -sin yaw)`.
 */

/** The yaw at which the camera looks along the tile direction (dx, dy). */
export function yawLooking(dx: number, dy: number): number {
  return Math.atan2(-dy, -dx);
}

/** The signed shortest turn (radians, −π..π) from one angle to another. */
export function shortestTurn(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** An angle eased toward a goal the short way, frame-rate independent (`rate` per second). */
export function easeAngle(from: number, to: number, dt: number, rate: number): number {
  return from + shortestTurn(from, to) * (1 - Math.exp(-Math.max(0, dt) * rate));
}

/** The tile direction the hero heads in, from `heading = atan2(dx, dy)` (see GameCanvas.face). */
export function headingDir(heading: number): { x: number; y: number } {
  return { x: Math.sin(heading), y: Math.cos(heading) };
}

export interface Lockable {
  x: number;
  y: number;
}

/**
 * The monster Tab locks onto. With nothing locked, the one nearest to where the camera looks (a cone in front weighs more
 * than distance alone); with one locked, the next in that order, so pressing Tab again cycles. Null when none is in range.
 */
export function nextLockTarget<T extends Lockable>(me: Lockable, forward: { x: number; y: number }, monsters: readonly T[], range: number, current: T | null): T | null {
  const fl = Math.hypot(forward.x, forward.y) || 1;
  const scored = monsters
    .map((m) => {
      const dx = m.x - me.x;
      const dy = m.y - me.y;
      const d = Math.hypot(dx, dy);
      const cos = d > 1e-6 ? (dx * forward.x + dy * forward.y) / (d * fl) : 1;
      // Smaller is better: distance, plus a penalty up to 8 tiles for being behind the camera.
      return { m, d, score: d + (1 - cos) * 4 };
    })
    .filter((s) => s.d <= range)
    .sort((a, b) => a.score - b.score);
  if (!scored.length) return null;
  const at = current ? scored.findIndex((s) => s.m === current) : -1;
  return scored[(at + 1) % scored.length].m;
}

/**
 * Screen-aligned key steps (W is (-1,-1), D is (+1,-1), S (+1,+1), A (-1,+1)) as a tile direction for a camera that looks along
 * `forward`: W goes the way the camera looks, S back, A and D to its left and right.
 */
export function keysToTile(forward: { x: number; y: number }, a: number, b: number): { x: number; y: number } {
  const fw = -(a + b) / 2;
  const rt = (a - b) / 2;
  const x = forward.x * fw - forward.y * rt;
  const y = forward.y * fw + forward.x * rt;
  return { x: Math.abs(x) < 1e-9 ? 0 : x, y: Math.abs(y) < 1e-9 ? 0 : y };
}
