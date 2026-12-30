import type RAPIER from '@dimforge/rapier3d-compat';
import { brace } from './brace';
import { cargoDef, isFish, sizeOf, weightOf } from './cargo';
import { square } from './carry';
import { LIFT_LIMIT, liftLimit } from './food';
import { add, clamp, dist, len, qConj, rotate, scale, sub, v3, yawOf, type Vec } from './math';
import { isWheel } from './parts';
import { PLAYER_STAND, type Player } from './players';
import type { World } from './world';

/** Hands on something too heavy for one bean: loose goods, or a block of a machine. Any number of beans can hold on to the same thing. */
export interface Haul {
  /** Goods or construct. */
  id: number;
  /** Block of the construct. */
  part?: number;
  /** Where the hands are, in the frame of the body they hold. */
  grip: Vec;
  /** The side of a machine that was on top when it was taken: two hands keep it there. */
  top: Vec;
  /** It still hangs on a gaff, a hook on a long pole, and is on its way up. */
  gaff?: boolean;
  /** It has come up through the surface. */
  rose?: boolean;
  /** For how long it has been too far away already, s. */
  slips?: number;
}

/** From the middle of a bean to its hands, metres. */
const ARM = 0.66;
/**
 * Hands stretch this far, and slip off further away: whoever stands behind a friend can still hold on.
 * They hang on a moment longer, unless it is that much further, as two who go round a corner never turn at the same time.
 */
const REACH = 1.0;
const SLIP = 1.7;
const HANGS = 0.5;
const HANGS_FAR = 0.5;
/** How far from where it is now a load is asked to swing round a bean on the move, radians. */
const LEAD = 0.35;
/** From how far a bean may take hold: as far as it reaches for anything else, the feet do the rest. */
const HAUL_REACH = 4;
/** Hands pull a little harder than the weight they can hold up for good, and keep some of it to steer. */
const SPARE = 1.25;
const LIFT = 0.94;
/** Taken from a step away, the feet go there first: for this long, s, this fast, m/s. */
const COMING = 1;
const STEP = 5;
/** Two hands keep a load level: N m for each radian of tilt, for each radian a second, and what they can do at most. */
const LEVEL = 260;
const STEADY = 60;
const TWIST = 90;
/** Whoever goes behind a load that they are still beside gives way until it is so far ahead of them, m, by so much of their pace in each step. */
const BEHIND = 0.45;
const YIELDS = 0.14;
/** Two who are nearer to each other than this along their way are side by side, m. */
const LEVELS = 0.25;
/** Looking up lifts the load by up to this much, metres. */
const RAISE = 1;

/** A fish in the water further away than this is taken with a gaff, which reaches so far down or out, m, and is there after so long, s. */
const HANDY = 1.3;
const GAFF = 3.8;
const STRIKES = 0.22;
/** It brings a fish up so fast, and in over the edge so fast, m/s. */
const HOIST = 1.3;
const SWING = 1.7;

const UP = v3(0, 1, 0);

/** What the hands are on, and what it weighs. Nothing when it is gone or held fast. */
export function hauled(w: World, h: Haul): { body: RAPIER.RigidBody; kg: number } | undefined {
  if (h.part === undefined) {
    const it = w.items.get(h.id);
    const body = w.itemBody(h.id);
    return it && body && !it.fixed && !it.held ? { body, kg: weightOf(it) } : undefined;
  }
  const m = w.machines.get(h.id);
  const p = m?.byId.get(h.part);
  return m && p && m.con.live && !m.anchored ? { body: m.bodyOf(p), kg: m.totalMass } : undefined;
}
/** What one bean takes off the ground together with others, kg, for what it can lift alone. */
export const haulLimit = (alone: number): number => alone * SPARE * LIFT;
/** Beans it takes to get something off the ground, without rice balls. */
export const beansToLift = (kg: number): number => Math.max(1, Math.ceil(kg / haulLimit(LIFT_LIMIT)));
/** How many beans have their hands on it. */
export function crew(w: World, id: number): number {
  let n = 0;
  for (const p of w.players.values()) if (p.haul?.id === id) n++;
  return n;
}
/** What a bean feels of the thing it helps to carry, kg. */
export function haulShare(w: World, p: Player): number {
  const t = p.haul && hauled(w, p.haul);
  return t ? Math.min(liftLimit(p), t.kg / crew(w, p.haul!.id)) : 0;
}

/** Stands on a part of that machine. */
export const aboard = (w: World, p: Player, con: number): boolean => p.floor !== null && [...(w.machines.get(con)?.bodies.values() ?? [])].some((b) => b.handle === p.floor);
/** Puts both hands on goods or on a block. Says what is wrong when that does not work. */
export function takeHold(w: World, p: Player, id: number, part?: number): string | undefined {
  if (p.seat || p.by) return undefined;
  if (part === undefined) {
    const it = w.items.get(id);
    if (!it || it.kind === 'bob') return undefined;
    if (it.held) return 'Bạn khác đang ôm món này.';
    if (it.fixed) return 'Món này đang được máy giữ.';
  } else {
    const m = w.machines.get(id);
    const at = m?.byId.get(part);
    if (!m || !at) return undefined;
    if (m.anchored) return 'Công trình có móng thì không nhấc lên được.';
    if (aboard(w, p, id)) return 'Đang đứng trên nó thì không nhấc được. Xuống đất đã.';
    if (isWheel(at.kind)) {
      // A wheel would only turn: the frame next to it holds better.
      const c = m.posOf(at);
      const next = m.con.parts.filter((x) => !isWheel(x.kind)).sort((a, b) => dist(m.posOf(a), c) - dist(m.posOf(b), c))[0];
      if (next) part = next.id;
    }
    if (!m.con.live) w.setLive(m.con, true);
  }
  const h: Haul = { id, part, grip: v3(), top: UP };
  const t = hauled(w, h);
  if (!t) return undefined;
  const me = p.body.translation();
  const c = t.body.translation();
  const mid = part === undefined ? c : w.machines.get(id)!.posOf(w.machines.get(id)!.byId.get(part)!);
  const r = part === undefined ? w.itemCollider(id)!.shape : undefined;
  if (dist(me, mid) > HAUL_REACH) return 'Xa quá, lại gần hơn.';
  const flat = v3(me.x - mid.x, 0, me.z - mid.z);
  const l = len(flat) || 1;
  const out = part === undefined ? Math.min(0.5, r && 'radius' in r ? (r as RAPIER.Ball).radius : 0.23) : 0.22;
  h.grip = rotate(qConj(t.body.rotation()), sub(add(mid, scale(flat, out / l)), c));
  const up = rotate(qConj(t.body.rotation()), UP);
  const most = Math.max(Math.abs(up.x), Math.abs(up.y), Math.abs(up.z));
  h.top = Math.abs(up.y) === most ? v3(0, Math.sign(up.y), 0) : Math.abs(up.x) === most ? v3(Math.sign(up.x), 0, 0) : v3(0, 0, Math.sign(up.z));
  const it = part === undefined ? w.items.get(id) : undefined;
  if (it && isFish(it.kind) && !p.swim && !p.dive?.under && dist(me, c) > HANDY && c.y < sizeOf(it) && w.terrain.at(c.x, c.z) < -0.15) h.gaff = true;
  w.letGo(p);
  p.haul = h;
  p.since = w.time;
  t.body.wakeUp();
  w.emit({ t: 'grab', at: mid });
  return undefined;
}

/** Two do not crowd at one end of a load: whoever is further on goes in front and pulls, the other comes behind it. Of more than two half of them go in front. */
type Turn = 'front' | 'back' | undefined;
function turnOf(w: World, p: Player): Turn {
  const { mx, mz } = p.input;
  const l = Math.hypot(mx, mz);
  if (l < 0.3) return undefined;
  const me = p.body.translation();
  let [others, ahead] = [0, 0];
  for (const q of w.players.values()) {
    if (q === p || q.haul?.id !== p.haul!.id) continue;
    const at = q.body.translation();
    others++;
    // Side by side it is whoever came to town first.
    if (((at.x - me.x) * mx + (at.z - me.z) * mz) / l > (q.id < p.id ? -LEVELS : LEVELS)) ahead++;
  }
  return others ? (ahead < Math.floor((others + 1) / 2) ? 'front' : 'back') : undefined;
}
/**
 * The way from a bean to where it wants the load. On the move goods swing in line with the walk, ahead of whoever pushes and
 * behind whoever pulls: at the side they would hang over the edge of every bridge and stair.
 */
function inLine(p: Player, to: Vec, end: Turn): Vec {
  const { mx, mz } = p.input;
  const l = Math.hypot(mx, mz);
  if (l < 0.3) return to;
  const s = end ? (end === 'front' ? -1 : 1) : mx * to.x + mz * to.z < -0.2 * l ? -1 : 1;
  const now = Math.atan2(to.x, to.z);
  const d = Math.atan2(s * mx, s * mz) - now;
  const a = now + clamp(Math.atan2(Math.sin(d), Math.cos(d)), -LEAD, LEAD);
  return v3(Math.sin(a), 0, Math.cos(a));
}

/** Out of the water at the end of a pole, by whoever stands on the shore: first straight up, along the wall of a quay, and in over its edge once it is high enough. */
function hoist(w: World, p: Player, h: Haul, body: RAPIER.RigidBody, kg: number, dt: number): void {
  const c = body.translation();
  const me = p.body.translation();
  const flat = v3(c.x - me.x, 0, c.z - me.z);
  const far = len(flat);
  if (p.swim || far > GAFF || me.y - c.y > GAFF) {
    p.haul = undefined;
    return w.emit({ t: 'drop', at: c });
  }
  const to = far > 0.05 ? scale(flat, 1 / far) : v3(Math.sin(p.face), 0, Math.cos(p.face));
  const turn = Math.atan2(to.x, to.z) - p.face;
  p.face += Math.atan2(Math.sin(turn), Math.cos(turn)) * clamp(12 * dt, 0, 1);
  if (far < REACH && me.y - c.y < 0.5) return void (h.gaff = undefined);
  if (w.time - p.since < STRIKES) return;
  if (!h.rose && c.y > 0) {
    // Heard once, however many hold on. One that is alive makes that noise by itself.
    const known = [...w.players.values()].some((q) => q.haul?.id === h.id && q.haul.rose);
    h.rose = true;
    if (!known && !w.fish.has(h.id)) w.emit({ t: 'splash', at: v3(c.x, 0, c.z), k: clamp(Math.cbrt(kg) * 0.2, 0.15, 1) });
  }
  const clears = c.y > me.y - PLAYER_STAND + sizeOf(w.items.get(h.id)!) + 0.08;
  const pv = p.body.linvel();
  const v = body.linvel();
  const m = kg / crew(w, h.id);
  const most = liftLimit(p) * SPARE * 9.81;
  const f = scale(v3((clears ? -to.x * SWING : 0) + pv.x - v.x, clamp((me.y - 0.08 - c.y) * 5, -1, HOIST) - v.y, (clears ? -to.z * SWING : 0) + pv.z - v.z), Math.min(m, liftLimit(p)) * 14);
  const imp = scale(v3(f.x, clamp(m * 9.81 + f.y, 0, most * LIFT), f.z), dt);
  brace(w, p, imp);
  body.applyImpulse(imp, true);
}

/** Everybody who holds on pulls towards their own hands, with no more than one bean can: enough of them, and it lifts off. */
export function stepHaul(w: World, p: Player, dt: number): void {
  const h = p.haul;
  if (!h) return;
  const t = hauled(w, h);
  if (!t || p.seat || p.by || p.carry || p.lift || (h.part !== undefined && aboard(w, p, h.id))) return void (p.haul = undefined);
  const { body, kg } = t;
  if (h.gaff) return hoist(w, p, h, body, kg, dt);
  const c = body.translation();
  const me = p.body.translation();
  const g = add(c, rotate(body.rotation(), h.grip));
  const flat = v3(g.x - me.x, 0, g.z - me.z);
  const far = len(flat);
  const coming = w.time - p.since < COMING;
  h.slips = far > SLIP && !coming ? (h.slips ?? 0) + dt : 0;
  if (far > (coming ? HAUL_REACH + 0.4 : SLIP + HANGS_FAR) || h.slips > HANGS || Math.abs(g.y - me.y) > 2) {
    p.haul = undefined;
    return w.emit({ t: 'drop', at: g });
  }
  const to = far > 0.05 ? scale(flat, 1 / far) : v3(Math.sin(p.face), 0, Math.cos(p.face));
  // Whoever carries looks at the load, whichever way the feet go.
  const turn = Math.atan2(to.x, to.z) - p.face;
  p.face += Math.atan2(Math.sin(turn), Math.cos(turn)) * clamp(12 * dt, 0, 1);
  const pv = p.body.linvel();
  if (coming && far > REACH) return p.body.setLinvel(v3(to.x * STEP, pv.y, to.z * STEP), true);
  const gv = body.velocityAtPoint(g);
  const n = crew(w, h.id);
  const m = kg / n;
  const most = liftLimit(p) * SPARE * 9.81;
  // Goods are held under their middle, a block where the hands are.
  const from = h.part === undefined ? c : g;
  const place = h.part === undefined ? turnOf(w, p) : undefined;
  const aim = h.part === undefined ? inLine(p, to, place) : to;
  const hand = v3(me.x + aim.x * ARM, me.y + 0.06 + clamp((p.input.pitch + 0.12) / 0.75, 0, 1) * RAISE, me.z + aim.z * ARM);
  const d = sub(hand, v3(g.x, from.y, g.z));
  const pace = Math.min(1, 3.5 / Math.max(len(d) * 9, 1e-6));
  const want = add(scale(d, 9 * pace), v3(pv.x, Math.max(-1, Math.min(1, pv.y)), pv.z));
  const f = scale(sub(want, gv), Math.min(m, liftLimit(p)) * 14);
  const up = clamp(m * 9.81 + f.y, 0, most * LIFT);
  const rest = Math.sqrt(Math.max(0, most * most - up * up));
  const side = Math.hypot(f.x, f.z);
  const k = side > rest ? rest / side : 1;
  const imp = v3(f.x * k * dt, up * dt, f.z * k * dt);
  brace(w, p, imp);
  if (h.part === undefined) {
    body.applyImpulse(imp, true);
    if (cargoDef(w.items.get(h.id)!.kind).shape === 'ball') {
      const a = body.angvel();
      body.setAngvel(v3(a.x * 0.85, a.y * 0.85, a.z * 0.85), true);
    } else square(body, yawOf(body.rotation()));
  } else {
    body.applyImpulseAtPoint(imp, g, true);
    const u = rotate(body.rotation(), h.top);
    const a = body.angvel();
    const twist = v3(-u.z * LEVEL - a.x * STEADY, 0, u.x * LEVEL - a.z * STEADY);
    body.applyTorqueImpulse(scale(twist, dt * Math.min(1, TWIST / Math.max(len(twist), 1e-6))), true);
  }
  if (place === 'back') {
    const l = Math.hypot(p.input.mx, p.input.mz);
    const [x, z] = [p.input.mx / l, p.input.mz / l];
    const pace = pv.x * x + pv.z * z;
    if ((c.x - me.x) * x + (c.z - me.z) * z < BEHIND && pace > 0) p.body.setLinvel(v3(pv.x - x * pace * YIELDS, pv.y, pv.z - z * pace * YIELDS), true);
  }
  // Nobody walks off alone with their half of it.
  const off = -((pv.x - gv.x) * to.x + (pv.z - gv.z) * to.z);
  const low = Math.max(0, me.y - c.y - 0.55);
  const out = Math.hypot(far, low);
  if (out > REACH && off > 0) {
    // Up a slope the load comes first, or it would be left behind on it.
    const hold = off * clamp((out - REACH) / 0.35, 0, low ? 0.97 : 0.86);
    p.body.setLinvel(v3(pv.x + to.x * hold, pv.y, pv.z + to.z * hold), true);
  }
}
