import { GROUPS } from './machine';
import { add, dot, norm, scale, v3, type Vec } from './math';
import { PLAYER_RADIUS, type Player } from './players';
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
