import { qAxis, qMul, qYaw, v3, type Quat, type Terrain, type Vec } from '@starlight/sim';

/*
 * What people have laid out on the sand between the huts of the fishing village: a walk of old boards from the landing stage to every
 * door, trays where the catch dries, a net, a castle. The models are made in tools/art/beach.py. Nobody bumps into any of it.
 */
interface Laid {
  name: string;
  at: Vec;
  q: Quat;
  size: number;
}
/** Steepest way up, and the turn that lays a thing on the slope. */
export function lie(t: Terrain, x: number, z: number, yaw: number): Quat {
  const dx = (t.at(x + 0.5, z) - t.at(x - 0.5, z)) / 1;
  const dz = (t.at(x, z + 0.5) - t.at(x, z - 0.5)) / 1;
  const l = Math.hypot(dx, dz);
  return l < 0.01 ? qYaw(yaw) : qMul(qAxis(v3(-dz / l, 0, dx / l), Math.atan(l)), qYaw(yaw));
}

/** Middle lines of the walk: to the hut in the middle, past the notice board to the northern one, past the table to the southern one. */
const WALKS: readonly (readonly (readonly [x: number, z: number])[])[] = [
  [[110.2, 71], [113.4, 71.2], [117, 72.3], [121, 72], [125, 73.3], [129.4, 74.4], [133.6, 74.3]],
  [[118.6, 71], [119.9, 68.6], [122.4, 65.5], [126.4, 64.4], [129.6, 65.4], [131.9, 66.4]],
  [[121.2, 73.2], [122.2, 76.4], [124.4, 79.6], [126.8, 81.3], [128.9, 80.9]],
];
/** Length of one piece, and half as wide as it is, m. */
const PIECE = 1.02;
const HALF = 0.66;

/** Points along a smooth line through `p`, one piece apart, and which way it runs there. */
function along(p: readonly (readonly [number, number])[]): { x: number; z: number; yaw: number }[] {
  const out: { x: number; z: number; yaw: number }[] = [];
  let [px, pz, left] = [p[0][0], p[0][1], PIECE / 2];
  const n = p.length - 1;
  for (let i = 1; i <= n * 40; i++) {
    const k = Math.min(n - 1, Math.floor(i / 40));
    const t = i / 40 - k;
    const at = (j: number): number => {
      const [a, b, c, d] = [p[Math.max(0, k - 1)][j], p[k][j], p[k + 1][j], p[Math.min(n, k + 2)][j]];
      return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
    };
    const [x, z] = [at(0), at(1)];
    left -= Math.hypot(x - px, z - pz);
    if (left <= 0) {
      out.push({ x, z, yaw: Math.atan2(x - px, z - pz) });
      left += PIECE;
    }
    [px, pz] = [x, z];
  }
  return out;
}
const PIECES = WALKS.flatMap(along);

/** Is this place on the walk of boards? */
export const onWalk = (x: number, z: number, m = 0): boolean =>
  x > 108 && x < 136 && z > 62 && z < 84 && PIECES.some((p) => {
    const [dx, dz, s, c] = [x - p.x, z - p.z, Math.sin(p.yaw), Math.cos(p.yaw)];
    return Math.abs(dx * s + dz * c) < PIECE / 2 + m && Math.abs(dx * c - dz * s) < HALF + m;
  });

const THINGS: readonly (readonly [name: string, x: number, z: number, yaw: number, size?: number])[] = [
  ['d_tray0', 118, 75.2, 0.5], ['d_tray1', 119.4, 76, 0.7], ['d_tray2', 118.1, 76.8, 0.4], ['d_tray2', 131.6, 70.2, 1.2], ['d_tray0', 132.5, 71.3, 1],
  ['d_tray1', 124.1, 84.1, 2.2], ['d_seine0', 116, 68.6, 0.35, 1.15], ['d_seine0', 122.8, 87.6, 2.9], ['d_castle0', 114.4, 80.4, 0.7], ['d_floats0', 135.6, 70.6, 2.4],
  ['d_floats0', 111.8, 73.9, 0.6], ['d_coco0', 125.7, 77.4, 1.9], ['d_coco0', 131.9, 78.8, 4], ['d_catch0', 111.6, 68.4, -1.2], ['d_catch0', 121.2, 80.8, 0.4],
];
export function hamlet(t: Terrain): Laid[] {
  const put = (name: string, x: number, z: number, yaw: number, size = 1): Laid => ({ name, at: v3(x, t.at(x, z) - 0.01, z), q: lie(t, x, z, yaw), size });
  return [...PIECES.map((p, i) => put(`d_walk${(i * 7 + (i >> 2)) % 3}`, p.x, p.z, p.yaw + (i % 2 ? Math.PI : 0))), ...THINGS.map((a) => put(...a))];
}
/** What the wind and the sea bring stays clear of all that. */
export const laidOut = (x: number, z: number): boolean => onWalk(x, z, 0.35) || THINGS.some((p) => Math.hypot(p[1] - x, p[2] - z) < 1.1);
