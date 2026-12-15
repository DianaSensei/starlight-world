import type { Vec2 } from '../data/model';

/** Longest single step of a sweep, in tiles: under half a tile, so no step can pass over a one-tile wall. */
export const SWEEP_STEP = 0.4;

/**
 * Moves `p` by velocity `v` (tiles per second) for `dt` seconds, in steps of at most SWEEP_STEP tiles.
 * A roll or a lunge moves many tiles a second, and on a slow frame one big step could land past a wall
 * it never touched. Blocked on one axis it slides along the other and drops the blocked axis's speed;
 * blocked on both it stops. `ok` says whether a spot is open. Changes `p` and `v` in place.
 */
export function sweep(p: Vec2, v: Vec2, dt: number, ok: (x: number, y: number) => boolean): void {
  const n = Math.max(1, Math.ceil((Math.hypot(v.x, v.y) * dt) / SWEEP_STEP));
  const h = dt / n;
  for (let i = 0; i < n && (v.x || v.y); i++) {
    const nx = p.x + v.x * h;
    const ny = p.y + v.y * h;
    if (ok(nx, ny)) (p.x = nx), (p.y = ny);
    else if (ok(nx, p.y)) (p.x = nx), (v.y = 0);
    else if (ok(p.x, ny)) (p.y = ny), (v.x = 0);
    else v.x = v.y = 0;
  }
}
