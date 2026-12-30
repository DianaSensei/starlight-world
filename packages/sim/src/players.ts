import type RAPIER from '@dimforge/rapier3d-compat';
import { BALL_STAND, glide, roll, wantsGlide, wantsRoll } from './air';
import { footing, lean, shove } from './brace';
import { cargoDef } from './cargo';
import { add, addScaled, clamp, norm, rotate, scale, sub, v3, type Vec } from './math';
import type { Coat } from './coat';
import { stepDive, type Dive } from './dive';
import { stay, stepRide, type Ride } from './elder';
import { legs, PUFFS, type FxId } from './food';
import { fling, landing, stepHeld, type Grip } from './friends';
import { haulShare, type Haul } from './haul';
import { arrive, bound, dropRope, hangs, pullOff } from './rope';
import { GROUPS, type Controls } from './machine';
import { sidestep, squirm, surefoot } from './sidestep';
import { onTug } from './tug';
import { groping } from './pots';
import { onChild, onShoulders, prancing } from './lion';
import type { World } from './world';

export interface PlayerInput {
  /** Wanted walking direction in world space, length up to 1. */
  mx: number;
  mz: number;
  /** Where the player looks. */
  yaw: number;
  pitch: number;
  jump: boolean;
  run: boolean;
  /** Careful steps: slower, and never over an edge. */
  slow: boolean;
  /** Curl up and roll. */
  roll: boolean;
  /** Driving controls, used while seated. */
  drive: Controls;
}
export const idleInput = (): PlayerInput => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, jump: false, run: false, slow: false, roll: false, drive: { fwd: 0, turn: 0, act: 0, down: 0 } });

export interface Player {
  id: number;
  /** Number in the deeds of the town, the same on every visit; 0 for a guest. */
  folk: number;
  name: string;
  color: number;
  /** Hat it chose, empty for the one that goes with its colour. */
  hat: string;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  input: PlayerInput;
  /** Facing, radians from +Z towards +X. */
  face: number;
  grounded: boolean;
  swim: boolean;
  /** When it last swam. */
  wet: number;
  jumpLock: number;
  /** Flung by something: until then its legs find nothing to steer with in the air, s. */
  reels?: number;
  air: number;
  seat: { c: number; p: number } | null;
  /** Moving body underfoot, by handle. */
  floor: number | null;
  carry: number;
  /** When it took hold of that, and the spot it is setting it down on: how near the goods have come to it, and since when. */
  since: number;
  put?: { at: Vec; until: number; yaw?: number; near: number; since: number };
  /** Friend held overhead, and what holds this bean itself. */
  lift: number;
  /** Something too heavy for one bean that it holds on to, with or without friends. */
  haul?: Haul;
  /** Rope in its hands, 0 for none, whether that is the line of a kite, and the pull on either side of them, N. */
  rope: number;
  line: boolean;
  /** It has its rod out, and that line runs over it. */
  rod: boolean;
  angles: boolean;
  tug?: [number, number];
  /** How far the hands are raised with it, m, and how fast it runs out through them, m/s; below zero it comes in. */
  up: number;
  flow: number;
  /** Since when it slides down a rope. */
  slid?: number;
  /** Pull of a rope that is tied to this bean, N; it fades within a moment. */
  leash: number;
  /** What ropes did to its speed in the last step, m/s: feet that hold push back as much. */
  yank?: Vec;
  by?: Grip;
  /** Clamps leave a bean alone until then. */
  freeAt: number;
  /** Where and by whom it was thrown, until it lands. */
  flown?: { x: number; z: number; at: number; by: string };
  /** Soap or glue on the feet, seconds left. */
  coat?: { k: Coat; s: number };
  /** White or black from head to foot, seconds left. */
  dust?: { k: 'flour' | 'soot'; s: number };
  emote: number;
  emoteAt: number;
  /** Food at work, seconds left of each effect. */
  fx: Partial<Record<FxId, number>>;
  /** Body heat: -1 frozen stiff, 0 fine, 1 too hot. */
  feel: number;
  /** Something overhead keeps rain, snow and icy wind off. */
  roof: boolean;
  /** Jumps left in the air. */
  puffs: number;
  /** Jump key was down in the last step. */
  jumpWas: boolean;
  /** When the jump key went down without a hop so far, and when the bean last stood on something it did not hop off. */
  asked: number;
  stood: number;
  /** For how long the legs have pushed on without getting anywhere, seconds. */
  pinned: number;
  /** The speed it set out with in the last step, on its own feet. */
  went?: Vec;
  /** Stood on its feet in the last step. */
  steps?: boolean;
  /** Hangs under an open lantern. */
  glide: boolean;
  /** Came down with the jump key still held from the flight or the climb: that press is used up, or the bean would hop on. */
  spent: boolean;
  /** Curled up, since when, and when it last kicked off. */
  roll: boolean;
  curlAt: number;
  rollAt: number;
  /** The button that has just wound up a line to its end is still held. It must not make the bean roll off the quay now. */
  winds?: boolean;
  dive?: Dive;
  /** Holds on to the old turtle under water. */
  ride?: Ride;
  /** Swam up to the turtle, and its keys are still down from that. */
  hauled?: boolean;
  /** Is at the bell of the wreck, which rings once for every visit. */
  rang?: boolean;
}
export const PLAYER_KG = 12;
/** Ways to go on at an edge, radians from the one wanted. */
const ALONG = [0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.45, -1.45];
/** Hardest push of the legs, N. */
const PUSH = 260;
export const PLAYER_RADIUS = 0.26;
/** Centre height above the ground while standing. */
export const PLAYER_STAND = 0.62;
export const WALK = 4.4;
export const RUN = 7.2;
const SLOW = 2.2;
/** With a bowl of sour soup inside a bean swims like a fish, m/s. */
const FINS = 5.4;
const JUMP = 7.4;
/** The jump key counts this long before the feet touch the ground, and this long after they have left it over an edge, s: nobody hits the very moment. */
const EARLY = 0.12;
const LATE = 0.1;
/** The same for whoever guesses where a bean goes before the news of it is here: speeds, m/s, how hard feet push on the ground and in the air, how fast it falls, m/s², and what the jump key forgives, s. */
export const LEGS = { slow: SLOW, jump: JUMP, grips: 60, steers: 16, falls: 9.81 * 2.75, early: EARLY, late: LATE };
/** Highest ledge a bean walks up without jumping, metres. */
export const STEP_UP = 0.56;
/** Edges that a swimmer can climb, metres above the water: a loaded raft lies a little below it. */
const AWASH = -0.2;
const HAUL = 1.2;
/** Edges that a bean in the air can pull itself onto, metres below its middle: its feet hang almost half a block lower. */
const RIM = { low: 0.42, high: 0.22 };
/** Whoever walks over an edge with another one so far ahead takes a longer step, m, as high as that: the feet leave a little faster, never faster than this, m/s. */
const STRIDE = { reach: [0.7, 0.95, 1.2], low: 0.8, high: 0.3, up: 3.2 };
/** Speed that carries a bean so much higher, m/s. A jump falls faster than real, so it feels crisp. */
const lift = (m: number): number => Math.sqrt(2 * 9.81 * 2.75 * Math.max(0.05, m));

export function spawnPlayer(w: World, id: number, name: string, color: number, at: Vec): Player {
  const { R, phys } = w;
  const body = phys.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).lockRotations().setLinearDamping(0).setCanSleep(false).setCcdEnabled(true));
  const collider = phys.createCollider(
    R.ColliderDesc.capsule(0.12, PLAYER_RADIUS).setMass(PLAYER_KG).setFriction(0.1).setRestitution(0).setTranslation(0, 0.05, 0).setCollisionGroups(GROUPS.bean >>> 0).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(8),
    body,
  );
  return { id, folk: 0, name, color, hat: '', body, collider, input: idleInput(), face: Math.PI / 2, grounded: false, swim: false, wet: -9, jumpLock: 0, air: 0, seat: null, floor: null, carry: 0, since: -9, lift: 0, rope: 0, line: false, rod: false, angles: false, up: 0, flow: 0, leash: 0, freeAt: 0, emote: 0, emoteAt: -99, fx: {}, feel: 0, roof: false, puffs: 0, jumpWas: false, asked: -9, stood: -9, pinned: 0, glide: false, spent: false, roll: false, curlAt: -9, rollAt: -9 };
}

/** A floating capsule: a spring holds the bean above the ground, so small steps and slopes feel smooth. */
export function stepPlayer(w: World, p: Player, dt: number): void {
  const { R, phys } = w;
  const b = p.body;
  if (p.seat || p.by) p.glide = p.roll = false;
  if (p.seat) {
    const m = w.machines.get(p.seat.c);
    const part = m?.byId.get(p.seat.p);
    if (!m || !part) return w.standUp(p);
    const at = addScaled(m.posOf(part), m.dirOf(part, { x: 0, y: 1, z: 0 }), 0.42);
    b.setTranslation(at, false);
    b.setLinvel(m.bodyOf(part).linvel(), false);
    const f = rotate(m.rotOf(part), { x: 0, y: 0, z: 1 });
    p.face = Math.atan2(f.x, f.z);
    return;
  }
  if (stepHeld(w, p, dt)) return;
  if (onTug(w, p, dt)) return;
  if (onShoulders(w, p, dt)) return;
  if (stepRide(w, p, dt)) return;
  if (stepDive(w, p, dt)) return;
  const at = b.translation();
  const v = b.linvel();
  const blind = groping(w, p);
  const inp = blind ?? prancing(w, p) ?? p.input;
  p.jumpLock = Math.max(0, p.jumpLock - dt);
  if (!p.input.roll) p.winds = false;
  const curl = wantsRoll(p, inp, p.coat?.k === 'glue');
  if (curl && !p.roll) p.curlAt = w.time;
  const stand = curl ? BALL_STAND : PLAYER_STAND + onChild(w, p);
  const reach = stand + (p.grounded ? 0.3 : 0.05);
  const feel = (skip?: number): RAPIER.ColliderShapeCastHit | null => phys.castShape(at, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: -1, z: 0 }, new R.Ball(0.18), 0, reach - 0.18, false, undefined, GROUPS.bean >>> 0, undefined, b, skip === undefined ? undefined : (c) => c.handle !== skip);
  let hit = feel();
  // Somebody has just built on this floor, and it is there again in a moment: nobody falls, and no jump is lost.
  if (!hit && p.grounded && p.jumpLock <= 0 && [...w.machines.values()].some((m) => w.time - m.born < 1.5 * dt)) return;
  // The flank of a ball is something to push along, not a step up: only its top carries a bean.
  const round = hit && w.items.get(w.itemAt(hit.collider.handle) ?? 0);
  if (hit && round && cargoDef(round.kind).shape === 'ball' && Math.abs(hit.normal1.y) < 0.93) hit = feel(hit.collider.handle);
  let ground: { vel: Vec; body: RAPIER.RigidBody | null; dist: number; n: Vec; built: boolean; pad: boolean; skin: 'ice' | Coat | undefined } | null = null;
  if (hit && p.jumpLock <= 0) {
    const n = hit.normal1;
    const gb = hit.collider.parent();
    const point = v3(at.x, at.y - hit.time_of_impact - 0.18, at.z);
    const part = w.partAt(hit.collider.handle);
    const ny = Math.abs(n.y);
    if (ny > 0.55) ground = { vel: !gb || gb.isFixed() ? v3() : w.itemAt(hit.collider.handle) ? { ...gb.linvel() } : gb.velocityAtPoint(point), body: gb, dist: hit.time_of_impact + 0.18, n: n.y < 0 ? scale(n, -1) : v3(n.x, n.y, n.z), built: !!part, pad: part?.kind === 'pad' && part.coat !== 'glue', skin: p.coat?.k ?? part?.coat ?? (part?.kind === 'ice' || hit.collider.handle === w.ice.handle ? 'ice' : undefined) };
  }
  // Walking into a low ledge: treat its top as the ground, so the spring lifts the bean onto it.
  if (ground && !curl && Math.hypot(inp.mx, inp.mz) > 0.3) {
    const l = Math.hypot(inp.mx, inp.mz);
    const probe = v3(at.x + (inp.mx / l) * 0.36, at.y + 0.2, at.z + (inp.mz / l) * 0.36);
    const low = PLAYER_STAND + 0.2;
    // Inside a wall it would find the seams between the blocks.
    const up = phys.castShape(probe, { x: 0, y: 0, z: 0, w: 1 }, { x: 0, y: -1, z: 0 }, new R.Ball(0.1), 0, low, true, undefined, GROUPS.bean >>> 0, undefined, b);
    if (up && !w.itemAt(up.collider.handle) && up.time_of_impact > 0.02 && Math.abs(up.normal1.y) > 0.8) {
      const rise = ground.dist + 0.2 - up.time_of_impact - 0.1;
      if (rise > 0.1 && rise < STEP_UP) ground.dist -= rise;
    }
  }
  const wasAir = !p.grounded;
  // Off the ground nobody rubs along a wall: on a rope the feet run, and a jump keeps its height.
  const { Min, Average } = R.CoefficientCombineRule;
  const rule = !ground || hangs(p) ? Min : Average;
  if (p.collider.frictionCombineRule() !== rule) p.collider.setFrictionCombineRule(rule);
  if (ground && fling(w, p, ground)) ground = null;
  p.floor = !ground?.body || ground.body.isFixed() ? null : ground.body.handle;
  p.grounded = ground !== null;
  const con = hit && p.floor !== null ? w.ownerAt(hit.collider.handle) : undefined;
  if (con !== undefined && p.went && !p.yank) lean(w, p, p.went, v, con);
  p.went = undefined;
  p.swim = !ground && at.y < 0.15;
  if (p.swim) p.wet = w.time;
  const drive = clamp(Math.hypot(inp.mx, inp.mz), 0, 1);
  const stuck = ground?.skin === 'glue';
  const load = (stuck ? 0.45 : 1) * clamp(1 - (p.carry ? w.carryWeight(p) : haulShare(w, p)) / (p.fx.strong ? 160 : 90), 0.6, 1) * legs(p);
  const spring = JUMP * (p.fx.fizz ? 1.28 : 1) * (p.feel <= -1 ? 0.8 : 1) * (stuck ? 0.55 : 1);
  const pressed = inp.jump && !p.jumpWas;
  p.jumpWas = inp.jump;
  if (pressed) p.asked = w.time;
  if (!inp.jump) p.spent = false;
  else if (ground && (p.glide || (p.rope && !p.line && wasAir))) p.spent = true;
  const hops = !p.spent && (inp.jump || w.time - p.asked < EARLY);
  // With the line of a kite in the hands that key lets it out.
  const careful = inp.slow && !p.line && ground !== null && !inp.jump;
  const speed = (p.swim ? (p.fx.fins ? FINS : 3) : careful ? SLOW : inp.run ? RUN : WALK) * load * drive;
  let dir = norm(v3(inp.mx, 0, inp.mz));
  if (p.hauled) dir = stay(w, p, dir);
  // Hands on something heavy, nobody steps off an edge either, except with a jump.
  if ((careful || (p.haul && ground && !inp.jump)) && drive > 0) {
    const floorAt = (d: Vec, k: number): boolean => phys.castRay(new R.Ray(v3(at.x + d.x * k, at.y, at.z + d.z * k), { x: 0, y: -1, z: 0 }), PLAYER_STAND + 0.7, true, undefined, GROUPS.bean >>> 0, undefined, b) !== null;
    // Cracks narrower than a block are stepped over.
    const safe = (d: Vec): boolean => floorAt(d, 0.3) || floorAt(d, 0.72);
    // Slides along the edge, whichever way it runs.
    if (!safe(dir)) {
      const d = ALONG.map((a) => scale(v3(dir.x * Math.cos(a) + dir.z * Math.sin(a), 0, dir.z * Math.cos(a) - dir.x * Math.sin(a)), Math.cos(a))).find(safe);
      dir = d ?? v3();
    }
  } else if (ground?.built && !curl && !inp.jump && !p.hauled && drive > 0.3) dir = surefoot(w, p, dir);
  const base = ground?.vel ?? v3();
  // Held up although the legs push.
  if (ground && !careful && !curl && !p.yank && drive > 0.3 && (v.x - base.x) * dir.x + (v.z - base.z) * dir.z < speed * 0.6) dir = sidestep(w, p, dir);
  const want = add(scale(dir, speed), v3(base.x, 0, base.z));
  const slick = ground?.skin === 'soap' || ground?.skin === 'ice';
  // Glued feet hold on to anything; others slip when a rope pulls harder than a bean can.
  const taut = bound(p);
  const firm = taut && !stuck ? pullOff(p, ((v.x - base.x) * dir.x + (v.z - base.z) * dir.z) / RUN) : 60;
  const grip = ground ? (ground.skin === 'soap' ? 3 : slick ? 5 : firm) : p.swim ? 14 : p.flown || w.time < (p.reels ?? 0) ? 2 : 16;
  const dv = sub(want, v3(v.x, 0, v.z));
  const step = grip * dt;
  let nv = v3(v.x, v.y, v.z);
  const rolling = curl && ground !== null && !stuck;
  if (rolling && ground) nv = roll(w, p, dir, drive, nv, { vel: ground.vel, n: ground.n, slick: ground.skin === 'soap' || ground.skin === 'ice' }, dt);
  else if (!curl && (ground || (drive > 0.05 && !taut) || p.swim)) nv = add(nv, footing(dv, ground ? p.yank : undefined, step));
  p.roll = curl && !stuck;
  // Short of an edge by a little it would hang there, or slide off: the arms do the rest.
  const rim = !ground && !p.swim && !p.roll && !p.haul && !inp.slow && p.jumpLock <= 0 && drive > 0.4 && v.y > -7 && !hangs(p) ? ledge(w, p, dir, at.y - RIM.low, at.y - RIM.high, true) : undefined;
  const pull = rim === undefined ? -Infinity : lift(rim + 0.5 - at.y);
  const far = rim === undefined && p.steps && !ground && !p.swim && !p.roll && !p.haul && !inp.slow && p.jumpLock <= 0 && drive > 0.4 && !hangs(p) ? STRIDE.reach.find((k) => ledge(w, p, dir, at.y - STRIDE.low, at.y - STRIDE.high, true, [k]) !== undefined) : undefined;
  p.steps = ground !== null;
  if (ground) {
    if (ground.pad && v.y - ground.vel.y < 0.5) {
      nv.y = Math.max(9.5, Math.min(16, -v.y * 1.15));
      p.jumpLock = 0.2;
      p.grounded = false;
      w.emit({ t: 'bounce', at });
    } else if (hops) {
      nv.y = ground.vel.y + spring;
      p.jumpLock = 0.22;
      p.asked = p.stood = -9;
      p.grounded = false;
      w.emit({ t: 'jump', at, who: p.id });
      ground.body?.applyImpulseAtPoint(v3(0, -PLAYER_KG * spring, 0), at, true);
    } else {
      p.stood = w.time;
      if (wasAir && v.y < -5) w.emit({ t: 'land', at, who: p.id });
      const gap = stand - ground.dist;
      const target = ground.vel.y + clamp(gap * 14, -6, 7);
      // A ball follows the slope as fast as it goes, but never down faster than it falls, so it leaves the ground over a crest.
      nv.y = rolling ? Math.max(target - ((nv.x - ground.vel.x) * ground.n.x + (nv.z - ground.vel.z) * ground.n.z) / ground.n.y, v.y - 26 * dt) : target;
      if (slick && !rolling) {
        // Nothing to hold on to: a slope pulls the bean down along itself.
        const { n } = ground;
        nv.x += n.x * n.y * 9.81 * dt;
        nv.z += n.z * n.y * 9.81 * dt;
        nv.y -= ((nv.x - ground.vel.x) * n.x + (nv.z - ground.vel.z) * n.z) / n.y;
      }
      if (ground.body?.isDynamic()) {
        // What is in the arms weighs on the floor too; a haul presses on the feet by itself.
        const f = (PLAYER_KG + w.carryWeight(p) - haulShare(w, p)) * 9.81 * dt;
        ground.body.applyImpulseAtPoint(v3(0, -f, 0), v3(at.x, at.y - ground.dist, at.z), true);
      }
      w.addWeight(hit!.collider.handle, PLAYER_KG + w.carryWeight(p));
    }
  } else if (p.swim) {
    const depth = 0.12 - at.y;
    nv.y += (clamp(depth * 22, -9.81, 26) - v.y * 3.2) * dt;
    const top = at.y > -0.7 && drive > 0.4 && !inp.slow ? ledge(w, p, dir, AWASH, HAUL) : undefined;
    if (top !== undefined) {
      // Hauls itself out: just enough to stand on the edge.
      nv.y = Math.max(nv.y, lift(top + 0.5 - at.y));
      w.emit({ t: 'jump', at, who: p.id });
    } else if (inp.jump && at.y > -0.35) nv.y = Math.max(nv.y, 4.6);
  } else if (pull > v.y) {
    nv.y = pull;
    p.jumpLock = 0.12;
  } else if (far !== undefined && p.asked <= p.stood) {
    nv.y = Math.min(STRIDE.up, (LEGS.falls * (far - 0.4)) / Math.max(1, speed) / 2);
  } else if (p.asked > p.stood && w.time - p.stood < LATE && !hangs(p) && !p.flown) {
    // The eye sees the edge later than the feet have left it.
    nv.y = Math.max(v.y, spring);
    p.jumpLock = 0.22;
    p.asked = p.stood = -9;
    w.emit({ t: 'jump', at, who: p.id });
  } else if (!(pressed && p.fx.gas && p.puffs > 0) && wantsGlide(w, p, v.y)) {
    p.asked = -9;
    if (!p.glide) w.emit({ t: 'open', at });
    p.glide = true;
    // Opening the lantern ends a throw: only free flight counts for the record.
    p.flown = undefined;
    nv = glide(w, p, dir, drive, v3(v.x, v.y, v.z), dt);
  } else {
    const top = hangs(p) && drive > 0.4 ? ledge(w, p, dir, at.y - 0.4, at.y + 0.8) : undefined;
    if (top !== undefined) {
      // From the rope over the edge.
      dropRope(w, p);
      p.spent = true;
      nv.y = Math.max(nv.y, lift(top + 0.7 - at.y));
      w.emit({ t: 'jump', at, who: p.id });
    }
    // A thrown bean flies like anything else.
    if (!p.flown && !taut) nv.y -= 9.81 * 1.75 * dt;
    if (pressed && p.fx.gas && p.puffs > 0 && !p.rope) {
      p.puffs--;
      // Gas and spice together burn.
      nv.y = p.fx.spicy ? 10 : 6.8;
      w.emit({ t: 'puff', at, hot: !!p.fx.spicy });
    }
  }
  if (ground || p.swim || !inp.jump) p.glide = false;
  nv.y = Math.max(nv.y, -38);
  if (ground && !rolling && drive > 0.3 && p.jumpLock <= 0) nv = push(w, p, dir, nv, Math.min(PUSH, grip * PLAYER_KG) * dt, con);
  if (drive <= 0.3 || p.rope) p.pinned = 0;
  const out = drive > 0.3 && !p.rope ? squirm(w, p, dir, Math.hypot(v.x - base.x, v.y - base.y, v.z - base.z), dt) : undefined;
  if (out) b.setTranslation(out, true);
  b.setLinvel(nv, true);
  if (ground) p.went = nv;
  if (rolling && Math.hypot(nv.x, nv.z) > 1) p.face = Math.atan2(nv.x, nv.z);
  else if (p.haul) p.glide = false;
  else if (blind) p.face = inp.yaw;
  else if (drive > 0.1 && !p.angles && (ground || p.swim || !p.rope)) {
    const a = Math.atan2(dir.x, dir.z);
    let d = a - p.face;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    p.face += d * clamp(14 * dt, 0, 1);
  } else if (p.carry || p.rope || inp !== p.input) {
    // Whoever is in a lion turns to where the eyes go, too.
    let d = inp.yaw - p.face;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    p.face += d * clamp(9 * dt, 0, 1);
  }
  if (p.grounded) p.puffs = PUFFS;
  if (p.slid !== undefined && (p.grounded || p.swim || !p.rope)) arrive(w, p);
  p.air = p.grounded ? 0 : p.air + dt;
  if (p.flown) landing(w, p);
  if (at.y < -25) w.respawn(p);
}

/** Top of a quay, a deck or a raft right in front of a bean in the water, in the air or on a rope that it can pull itself onto, between two heights. With `room` only where it would fit in. */
function ledge(w: World, p: Player, dir: Vec, low: number, high: number, room = false, reaches: readonly number[] = room ? [0.5] : [0.5, 0.8]): number | undefined {
  const { R, phys } = w;
  const at = p.body.translation();
  const flat = { x: 0, y: 0, z: 0, w: 1 };
  // Shores and hulls lean, so the edge may be a little further in.
  for (const reach of reaches) {
    const from = v3(at.x + dir.x * reach, high + 0.4, at.z + dir.z * reach);
    const hit = phys.castShape(from, flat, { x: 0, y: -1, z: 0 }, new R.Ball(0.12), 0, high - low + 0.4, true, undefined, GROUPS.climb >>> 0, undefined, p.body);
    if (!hit || hit.time_of_impact < 0.02 || Math.abs(hit.normal1.y) < 0.8 || w.itemAt(hit.collider.handle)) continue;
    const top = from.y - hit.time_of_impact - 0.12;
    if (top <= low || top >= high) continue;
    if (!room || !phys.intersectionWithShape(v3(from.x, top + 0.5, from.z), flat, new R.Capsule(0.12, PLAYER_RADIUS - 0.04), undefined, GROUPS.climb >>> 0, undefined, p.body, (c) => !c.isSensor() && !w.itemAt(c.handle))) return top;
  }
  return undefined;
}

/** Feet against goods in the way: the push is real, so a dry floor can win. Returns the bean's own speed after it. */
function push(w: World, p: Player, dir: Vec, v: Vec, impulse: number, con: number | undefined): Vec {
  const { R, phys } = w;
  const at = p.body.translation();
  const hit = phys.castShape(v3(at.x, at.y - PLAYER_STAND + 0.24, at.z), { x: 0, y: 0, z: 0, w: 1 }, dir, new R.Ball(0.14), 0, 0.45, true, undefined, GROUPS.bean >>> 0, undefined, p.body);
  const it = hit ? w.items.get(w.itemAt(hit.collider.handle) ?? -1) : undefined;
  const body = it && it.id !== p.carry && !it.fixed ? w.itemBody(it.id) : undefined;
  if (!hit || !body) return v;
  const fast = (o: Vec): number => o.x * dir.x + o.z * dir.z;
  const mine = fast(v);
  const its = fast(body.linvel());
  if (hit.time_of_impact < 0.26 && mine > its) {
    // Low down, or a tall box would tip over its front edge.
    const c = body.translation();
    const imp = scale(dir, Math.min(impulse, (mine - its) * body.mass()));
    body.applyImpulseAtPoint(imp, v3(c.x, c.y - 0.12, c.z), true);
    shove(w, p, hit.collider, imp, con);
  }
  // Walks up to it, then goes only as fast as it does.
  const top = Math.max(0, fast(body.linvel())) + Math.max(0, hit.time_of_impact - 0.2) * 12;
  return mine > top ? add(v, scale(dir, top - mine)) : v;
}
