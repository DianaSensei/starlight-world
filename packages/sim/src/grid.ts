import { qAxis, qMul, type Quat, type Vec } from './math';

/** Edge of one building cell, metres. */
export const CELL = 0.5;

/** 0 +X, 1 -X, 2 +Y, 3 -Y, 4 +Z, 5 -Z. The opposite of d is d ^ 1. */
export type Dir = 0 | 1 | 2 | 3 | 4 | 5;
export const DIRS: readonly Vec[] = [
  { x: 1, y: 0, z: 0 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: -1, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: 0, y: 0, z: -1 },
];
export const opposite = (d: Dir): Dir => (d ^ 1) as Dir;

const X: Vec = { x: 1, y: 0, z: 0 };
const Y: Vec = { x: 0, y: 1, z: 0 };
const Z: Vec = { x: 0, y: 0, z: 1 };
const H = Math.PI / 2;
/** Rotation that takes a part's own +Y to each direction. */
const DIR_ROT: readonly Quat[] = [qAxis(Z, -H), qAxis(Z, H), qAxis(X, 0), qAxis(X, Math.PI), qAxis(X, H), qAxis(X, -H)];
const TABLE: Quat[] = [];
for (let d = 0; d < 6; d++) for (let y = 0; y < 4; y++) TABLE.push(qMul(DIR_ROT[d], qAxis(Y, y * H)));

/** Orientation of a part: its own +Y points along `dir`, its own +Z (front) is turned by `yaw` quarter turns. */
export const partRot = (dir: Dir, yaw: number): Quat => TABLE[dir * 4 + (yaw & 3)];

export const cellKey = (x: number, y: number, z: number): string => `${x},${y},${z}`;

/** Closest axis direction to a vector. */
export function nearestDir(v: Vec): Dir {
  const ax = Math.abs(v.x);
  const ay = Math.abs(v.y);
  const az = Math.abs(v.z);
  if (ay >= ax && ay >= az) return v.y >= 0 ? 2 : 3;
  if (ax >= az) return v.x >= 0 ? 0 : 1;
  return v.z >= 0 ? 4 : 5;
}
