import { GROUPS } from './machine';
import { add, addScaled, dot, norm, scale, v3, type Vec } from './math';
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

/** How long somebody pushes on without getting anywhere before they squirm, seconds, and how fast that goes, m/s. */
const HELD = 0.1;
const SQUIRM = 2;
/** Slower than this is getting nowhere, m/s. */
const NOWHERE = 0.3;
/** How much thinner a bean can make itself, metres. */
const THINNER = [0.01, 0.025, 0.045, 0.07, 0.1];

/** Pressed from two sides that face each other. Only one side, or a corner, is just a wall in the way. */
function squeezed(w: World, p: Player): boolean {
  const sides: Vec[] = [];
  w.phys.contactPairsWith(p.collider, (o) =>
    w.phys.contactPair(p.collider, o, (m, flipped) => {
      const n = m.normal();
      if (m.numContacts() && Math.abs(n.y) < 0.5) sides.push(scale(n, flipped ? -1 : 1));
    }),
  );
  return sides.some((a, i) => sides.slice(i + 1).some((b) => dot(a, b) < -0.5));
}

/**
 * Two walls a little closer together than a bean is wide hold whoever ran in between them for good: each pushes as hard as the other, and the legs
 * are too weak against both. There a bean makes itself thin and squirms the way it wants to go, but never to where it is narrower still.
 * Returns where it gets to in this step.
 */
export function squirm(w: World, p: Player, dir: Vec, speed: number, dt: number): Vec | undefined {
  p.pinned = speed < NOWHERE ? p.pinned + dt : 0;
  if (p.pinned < HELD || !squeezed(w, p)) return undefined;
  const { R, phys } = w;
  const at = p.body.translation();
  const to = addScaled(at, dir, SQUIRM * dt);
  const fits = (q: Vec, thin: number): boolean => !phys.intersectionWithShape(v3(q.x, q.y + 0.05, q.z), FLAT, new R.Capsule(0.12, PLAYER_RADIUS - thin), undefined, GROUPS.bean >>> 0, undefined, p.body, (c) => !c.isSensor());
  const thin = THINNER.find((t) => fits(at, t));
  return thin !== undefined && fits(to, thin) ? to : undefined;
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
