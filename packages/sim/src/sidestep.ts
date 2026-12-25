import { GROUPS } from './machine';
import { add, dot, norm, scale, v3, type Vec } from './math';
import { PLAYER_RADIUS, PLAYER_STAND, type Player } from './players';
import type { World } from './world';

/** How far to the side a bean looks for a way round, metres. */
const SIDES = [0.5, 0.85];
/** From how near it goes round something, metres: goods in its arms touch that first. */
const AHEAD = 0.4;
const LADEN = 0.85;
const FLAT = { x: 0, y: 0, z: 0, w: 1 };

/** Direction for the feet when something narrow stands in the way, such as a lamp post: round it, on the nearer side. */
export function sidestep(w: World, p: Player, dir: Vec): Vec {
  const { R, phys } = w;
  const at = p.body.translation();
  const ball = new R.Ball(PLAYER_RADIUS - 0.02);
  const look = (from: Vec, to: Vec, far: number) => phys.castShape(from, FLAT, to, ball, 0, far, true, undefined, GROUPS.bean >>> 0, undefined, p.body);
  const hit = look(at, dir, p.carry ? LADEN : AHEAD);
  // Only what stands still and upright: goods are pushed, slopes and steps are climbed.
  if (!hit || Math.abs(hit.normal1.y) > 0.5 || hit.collider.parent()?.isDynamic() || w.itemAt(hit.collider.handle)) return dir;
  const right = v3(-dir.z, 0, dir.x);
  const near = dot(hit.normal1, right) * dot(hit.normal1, dir) > 0 ? -1 : 1;
  for (const k of SIDES)
    for (const s of [near, -near]) {
      const way = scale(right, s);
      if (!look(at, way, k) && !look(add(at, scale(way, k)), dir, 1)) return norm(add(scale(dir, 0.35), way));
    }
  return dir;
}

/** Where the feet feel for the floor: so far ahead, and so far to both sides, metres. What lies further down than that is a drop. */
const AHEAD_OF = 0.5;
const BESIDE = 0.12;
const DROP = 0.7;
/** Ways back onto it, radians from the one wanted. */
const BACK = [0.2, -0.2, 0.42, -0.42];

/**
 * Direction for the feet along the edge of something built: a step that only just misses the floor is not meant, so nobody slips
 * off the side of a narrow bridge. Whoever turns towards the edge goes over it. A hillside is no edge: there one goes where one looks.
 */
export function surefoot(w: World, p: Player, dir: Vec): Vec {
  const { R, phys } = w;
  const at = p.body.translation();
  const floor = (x: number, z: number): boolean => phys.castRay(new R.Ray(v3(x, at.y, z), { x: 0, y: -1, z: 0 }), PLAYER_STAND + DROP, true, undefined, GROUPS.bean >>> 0, undefined, p.body) !== null;
  const safe = (d: Vec): boolean => [BESIDE, -BESIDE].every((s) => floor(at.x + d.x * AHEAD_OF - d.z * s, at.z + d.z * AHEAD_OF + d.x * s));
  if (safe(dir)) return dir;
  return BACK.map((a) => v3(dir.x * Math.cos(a) + dir.z * Math.sin(a), 0, dir.z * Math.cos(a) - dir.x * Math.sin(a))).find(safe) ?? dir;
}
