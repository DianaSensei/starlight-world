import type RAPIER from '@dimforge/rapier3d-compat';
import { brace } from './brace';
import { cargoDef, isKite, sizeOf, weightOf } from './cargo';
import { liftLimit } from './food';
import { add, clamp, cross, dist, dot, len, lerp, rotate, scale, sub, v3, yawOf, type Vec } from './math';
import { PLAYER_KG, PLAYER_RADIUS, type Player } from './players';
import { pullOff, tied } from './rope';
import type { World } from './world';

/** Furthest goods in hand turn ahead of where they are, radians. */
const SWING = 0.9;
/** Goods this far from where the hands want them slip away, metres. */
const SLIP = 2.2;
/** Hands reach further than that for a moment after they took hold. */
const FETCH = 0.8;
/** Goods this far behind are caught on something, metres. */
const SNAG = 1.2;
/** Furthest from the bean that goods are set down, metres. */
export const PUT_REACH = 2;
/** Beans lean over the rim of a vehicle, so they reach further there. */
export const BED_REACH = 2.9;
/** Time allowed to set something down, s. */
const PUT_TIME = 0.75;
const OVER_TIME = 1.2;
/** Goods that get no nearer to their spot for so long are held up on the way, s. */
const HELD_UP = 0.18;
/** So much of what they hold beans press to their belly, m, and how fast they step back from a wall to make room for it, m/s. */
const HUG = 0.06;
const BACK = 1.4;
/** Whoever climbs out of the water does so belly first, goods and all, s. */
const SHAKE = 0.7;
/** Height at which goods cross the rim of a cart, above where they will stand, metres. */
const RIM = 0.6;

/** A kite is carried like that, m to the right and up: with its edge into the wind. */
const BESIDE = [0.55, 0.45] as const;

/** How fast something flies out of the hands, m/s. A kite is only tossed up. */
export const throwSpeed = (kg: number, kind = ''): number => Math.min(kind === 'snow' ? 14 : isKite(kind) ? 5 : 9, 95 / kg + 2.5);
export const LOB = 0.35;
/** Direction of a throw: a little above where the bean looks. */
export function throwDir(yaw: number, pitch: number, lob = LOB): Vec {
  const up = Math.min(1.2, pitch + lob);
  return v3(Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up));
}

/** Turns goods upright and square with the bean, so they sit neatly in its hands and stack well. */
export function square(body: RAPIER.RigidBody, face: number): void {
  const q = body.rotation();
  const up = rotate(q, v3(0, 1, 0));
  const tip = cross(up, v3(0, 1, 0));
  const s = len(tip);
  const lean = Math.atan2(s, up.y);
  const axis = s > 1e-3 ? scale(tip, 1 / s) : up.y < 0 ? rotate(q, v3(1, 0, 0)) : v3();
  const quarter = Math.PI / 2;
  const off = face - yawOf(q);
  const turn = Math.abs(up.y) > 0.4 ? off - Math.round(off / quarter) * quarter : 0;
  const want = v3(axis.x * lean * 11, axis.y * lean * 11 + turn * 11, axis.z * lean * 11);
  const l = len(want);
  const k = l > 9 ? 9 / l : 1;
  const v = body.angvel();
  body.setAngvel(v3(lerp(v.x, want.x * k, 0.35), lerp(v.y, want.y * k, 0.35), lerp(v.z, want.z * k, 0.35)), true);
}

/** Starts to set goods down on a spot; the hands do the rest. False when it is out of reach. */
export function putAt(w: World, p: Player, at: Vec, yaw?: number): boolean {
  if (!p.carry || dist(p.body.translation(), at) > (yaw === undefined ? PUT_REACH + 0.5 : BED_REACH + 0.1)) return false;
  p.put = { at: { ...at }, until: w.time + (yaw === undefined ? PUT_TIME : OVER_TIME), yaw, near: Infinity, since: w.time };
  return true;
}

/** Pulls carried goods towards the hands, or to the spot they are being set down on, with a limited force, so heavy or stuck things lag behind. */
export function stepCarry(w: World, p: Player, dt: number): void {
  if (!p.carry) return;
  const it = w.items.get(p.carry);
  const body = w.itemBody(p.carry);
  if (!it || !body || it.held !== p.id || p.seat) return w.letGo(p);
  const me = p.body.translation();
  const c = body.translation();
  const pv = p.body.linvel();
  const ground = (p.floor !== null ? w.phys.getRigidBody(p.floor)?.linvel() : undefined) ?? v3();
  let goal: Vec;
  if (p.put) {
    // The spot rides along with a moving floor.
    const at = (p.put.at = add(p.put.at, scale(ground, dt)));
    const off = Math.hypot(at.x - c.x, at.z - c.z);
    // Across first, then down. A rim takes one step more: up, across, down.
    if (p.put.yaw === undefined) goal = v3(at.x, at.y + clamp((off - 0.06) * 1.3, 0, 0.4), at.z);
    else if (off < 0.05) goal = { ...at };
    else goal = off > 0.3 && c.y < at.y + RIM - 0.12 ? v3(c.x, at.y + RIM, c.z) : v3(at.x, at.y + RIM, at.z);
    const left = dist(at, c);
    if (left < p.put.near - 0.01) [p.put.near, p.put.since] = [left, w.time];
    const late = w.time > p.put.until || (p.put.yaw === undefined && w.time - p.put.since > HELD_UP);
    if (left < 0.045 || late) {
      // A post or an edge is in the way of the goods, but not of the arms: they go round it.
      const spot = v3(at.x, at.y + 0.05, at.z);
      if (left > 0.12 && p.put.yaw === undefined && clear(w, p, spot)) body.setTranslation(spot, true);
      body.setLinvel(v3(ground.x, ground.y, ground.z), true);
      body.setAngvel(v3(), true);
      w.emit({ t: 'drop', at: { ...body.translation() } });
      return w.letGo(p);
    }
  } else if (isKite(it.kind)) goal = add(me, v3(-Math.cos(p.face) * BESIDE[0], BESIDE[1], Math.sin(p.face) * BESIDE[0]));
  else {
    const look = v3(Math.sin(p.input.yaw) * Math.cos(p.input.pitch), Math.sin(p.input.pitch), Math.cos(p.input.yaw) * Math.cos(p.input.pitch));
    // Looking down lowers the goods, but on the move they stay clear of the ground.
    const low = lerp(-0.75, -0.05, clamp(Math.hypot(pv.x - ground.x, pv.z - ground.z) - 0.3, 0, 1));
    const reach = v3(look.x, clamp(look.y, low, 0.9), look.z);
    // Goods behind the bean swing around it instead of straight through.
    const yaw = Math.atan2(reach.x, reach.z);
    const now = Math.atan2(c.x - me.x, c.z - me.z);
    const turn = Math.atan2(Math.sin(yaw - now), Math.cos(yaw - now));
    const aim = Math.abs(turn) > SWING ? now + Math.sign(turn) * SWING : yaw;
    const out = Math.abs(turn) > SWING ? 0.9 : 0.78;
    goal = add(me, v3(Math.sin(aim) * out, 0.15 + reach.y * 1.15, Math.cos(aim) * out));
    makeRoom(w, p, c, sizeOf(it), ground);
  }
  // What the water helps to carry is too much for the hands out of it. A swimmer keeps it below the surface.
  if (cargoDef(it.kind).wet && weightOf(it) > liftLimit(p)) {
    if (c.y > -0.1) return w.letGo(p);
    goal.y = Math.min(goal.y, -0.3);
  }
  const d = sub(goal, c);
  if (len(d) > (w.time - p.since < FETCH ? 5 : p.put ? BED_REACH + 0.5 : SLIP)) {
    w.emit({ t: 'drop', at: { ...c } });
    return w.letGo(p);
  }
  // A post the bean slipped past keeps hold of the goods: they are lifted round it, if there is room before the hands.
  if (!p.put && len(d) > SNAG && w.time - p.since > FETCH && clear(w, p, goal)) {
    body.setTranslation(goal, true);
    body.setLinvel(pv, true);
    return;
  }
  const m = body.mass();
  const v = body.linvel();
  const wantV = add(scale(d, 12), p.put ? ground : pv);
  const dv = sub(wantV, v);
  // What hangs on a rope is held back by it: arms pull no harder than on the rope itself, and the feet feel it.
  const drags = tied(w, it.id);
  const maxDv = (drags ? Math.min(60, (pullOff(p) * PLAYER_KG) / m) : 60) * dt;
  const l = len(dv);
  // Nobody lifts or drives the floor they stand on by pulling at it.
  const imp = scale(l > maxDv ? scale(dv, maxDv / l) : dv, touches(w, p) ? m * 0.12 : m);
  if (drags) brace(w, p, imp);
  imp.y += m * body.gravityScale() * 9.81 * dt;
  body.applyImpulse(imp, true);
  if (cargoDef(it.kind).shape !== 'ball') return square(body, p.put?.yaw ?? p.input.yaw);
  const av = body.angvel();
  body.setAngvel(v3(av.x * 0.8, av.y * 0.8, av.z * 0.8), true);
}
/** Before a wall the goods need their room: the bean stops that much earlier, and steps back when it turns to the wall with them. What only stands beside its way does not stop it. */
function makeRoom(w: World, p: Player, c: Vec, r: number, ground: Vec): void {
  if (w.time - p.wet < SHAKE) return;
  const me = p.body.translation();
  const n = v3(Math.sin(p.input.yaw), 0, Math.cos(p.input.yaw));
  const keep = PLAYER_RADIUS + r - HUG;
  const gap = (c.x - me.x) * n.x + (c.z - me.z) * n.z;
  if (gap >= keep || Math.abs(c.y - me.y) > 0.75) return;
  const firm = (o: RAPIER.Collider): boolean => !o.isSensor() && (!o.parent()?.isDynamic() || !!w.partAt(o.handle));
  const wall = w.phys.castShape(me, { x: 0, y: 0, z: 0, w: 1 }, n, p.collider.shape, 0, r * 2, true, undefined, undefined, undefined, p.body, firm);
  if (!wall || Math.abs(wall.normal1.y) > 0.5) return;
  const v = p.body.linvel();
  const over = dot(sub(v, ground), n) + Math.min(BACK, (keep - gap) * 8);
  if (over > 0) p.body.setLinvel(v3(v.x - n.x * over, v.y, v.z - n.z * over), true);
}
/** True when the goods in hand would fit at a spot, with nothing between it and the bean. */
function clear(w: World, p: Player, at: Vec): boolean {
  const col = w.itemCollider(p.carry);
  if (!col) return false;
  const me = p.body.translation();
  const own = (c: RAPIER.Collider): boolean => !c.isSensor() && c.handle !== col.handle && c.handle !== p.collider.handle;
  if (w.phys.intersectionWithShape(at, col.rotation(), col.shape, undefined, undefined, undefined, undefined, own)) return false;
  const way = sub(at, me);
  return !w.phys.castRay(new w.R.Ray(me, way), 1, true, undefined, undefined, undefined, undefined, own);
}
/** True while the goods in hand press against what the bean stands on. */
function touches(w: World, p: Player): boolean {
  const col = w.itemCollider(p.carry);
  let hit = false;
  if (col && p.floor !== null) w.phys.contactPairsWith(col, (o) => (hit ||= o.parent()?.handle === p.floor));
  return hit;
}
